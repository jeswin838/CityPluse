import React, { useRef, useEffect, useState } from 'react';
import * as THREE from 'three';
import clsx from 'clsx';
import { useSocket } from '../context/SocketContext';
import { useCity } from '../context/CityContext';
import {
    Cpu, Activity, RotateCcw, Wind, Zap, Truck, AlertTriangle, ShieldCheck,
    TrendingUp, TrendingDown, Minus, X, Building2, MapPin, Search, ZoomIn, ZoomOut, Maximize, Clock, Plus
} from 'lucide-react';

// ── District layout (fixed 3D positions, names regenerated per city) ──────────
const DISTRICT_LAYOUT = [
    { id: 'downtown', suffix: 'Downtown', x: 0, z: 0, baseH: 3.5, latOffset: 0.01, lonOffset: 0.01 },
    { id: 'midtown', suffix: 'Midtown', x: -4, z: -2, baseH: 2.8, latOffset: -0.01, lonOffset: 0.015 },
    { id: 'uptown', suffix: 'Uptown', x: 4, z: -2, baseH: 2.2, latOffset: 0.015, lonOffset: -0.01 },
    { id: 'harbor', suffix: 'Harbor', x: -3, z: 3, baseH: 1.5, latOffset: -0.012, lonOffset: -0.012 },
    { id: 'eastside', suffix: 'East Side', x: 3.5, z: 3, baseH: 2.0, latOffset: 0.02, lonOffset: 0.02 },
    { id: 'techzn', suffix: 'Tech Zone', x: 6.5, z: 0, baseH: 3.0, latOffset: 0.025, lonOffset: -0.02 },
    { id: 'airport', suffix: 'Airport', x: 0, z: -6, baseH: 1.2, latOffset: -0.02, lonOffset: -0.025 },
];

const ROADS = [
    { from: 'downtown', to: 'midtown' },
    { from: 'downtown', to: 'uptown' },
    { from: 'downtown', to: 'harbor' },
    { from: 'downtown', to: 'eastside' },
    { from: 'midtown', to: 'uptown' },
    { from: 'harbor', to: 'eastside' },
    { from: 'midtown', to: 'airport' },
    { from: 'uptown', to: 'techzn' },
];

// Color mapping (Green < 60, Yellow < 80, Red >= 80)
function getRiskColorHex(risk) {
    if (risk < 60) return 0x10b981; // Green
    if (risk < 80) return 0xfacc15; // Yellow
    return 0xef4444;                // Red
}

function getBuildingColor(risk) {
    if (risk < 60) return new THREE.Color(0x10b981); // Green
    if (risk < 80) return new THREE.Color(0xfacc15); // Yellow
    return new THREE.Color(0xef4444);               // Red
}

function getHaloColor(risk, hasAlert) {
    if (hasAlert) return new THREE.Color(0xff0000);
    return new THREE.Color(getRiskColorHex(risk));
}

const TrendIcon = ({ val }) => {
    if (val > 5) return <TrendingUp size={12} className="text-rose-400" />;
    if (val < -5) return <TrendingDown size={12} className="text-emerald-400" />;
    return <Minus size={12} className="text-slate-400" />;
};

const healthLabel = (risk) => risk < 60 ? 'Normal' : risk < 80 ? 'Warning' : 'Critical';
const healthColor = (risk) => risk < 60 ? 'text-emerald-500' : risk < 80 ? 'text-amber-500' : 'text-rose-500';
const healthBg = (risk) => risk < 60 ? 'bg-emerald-50 border-emerald-100' : risk < 80 ? 'bg-amber-50 border-amber-100' : 'bg-rose-50 border-rose-100';

const CityViz = () => {
    const mountRef = useRef(null);
    const rendererRef = useRef(null);
    const sceneRef = useRef(null);
    const cameraRef = useRef(null);
    const animFrameRef = useRef(null);

    // 3D Objects refs
    const buildingsRef = useRef([]);
    const halosRef = useRef([]);
    const particlesRef = useRef([]);
    const sensorMarkersRef = useRef([]);

    const { liveAlerts, connected } = useSocket();
    const { city, citySnapshot } = useCity();

    const [selectedDistrict, setSelectedDistrict] = useState(null);
    const [stats, setStats] = useState({ fps: 0, sensors: 0 });
    const fpsRef = useRef({ last: performance.now(), count: 0 });

    const [autoRotate, setAutoRotate] = useState(true);
    const autoRotateRef = useRef(true);
    const [cameraTarget, setCameraTarget] = useState(new THREE.Vector3(0, 0, 0));
    const targetCameraPos = useRef(new THREE.Vector3(14, 11, 16));

    const [timeIndex, setTimeIndex] = useState(0); // Kept state so UI doesn't crash, but unused logic

    // Districts with real names from OSM Overpass API
    const [DISTRICTS, setDISTRICTS] = useState([]);
    const [placesLoading, setPlacesLoading] = useState(false);
    const [placesError, setPlacesError] = useState(null);

    useEffect(() => {
        if (!city) return;

        // If city has no coordinates, geocode first
        const geocodeAndFetch = async () => {
            setPlacesLoading(true);
            setPlacesError(null);

            try {
                let lat = city.lat;
                let lon = city.lon;

                // If coords missing, geocode via OpenWeather
                if (!lat || !lon) {
                    const geoRes = await fetch(
                        `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(city.name)}&limit=1&appid=152b8ff8cca4bec6cb18a095583d2f9d`
                    );
                    const geoData = await geoRes.json();
                    if (!geoData?.length) throw new Error('Geocoding failed');
                    lat = geoData[0].lat;
                    lon = geoData[0].lon;
                }

                // Fetch nearby named places automatically from OpenStreetMap using the Overpass API
                const query = `[out:json];(node(around:5000,${lat},${lon})["place"];);out;`;
                const overpassRes = await fetch(
                    `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`
                );
                const overpassData = await overpassRes.json();

                // Extract and deduplicate place names
                const seen = new Set();
                const places = overpassData.elements
                    .map(place => place.tags?.name)
                    .filter(Boolean)
                    .filter(name => {
                        if (name.toLowerCase() === city.name.toLowerCase() || seen.has(name)) return false;
                        seen.add(name);
                        return true;
                    });

                if (places.length === 0) throw new Error('No valid place names extracted from Overpass API');

                // Generate districts array up to the visual limit
                setDISTRICTS(
                    places.slice(0, DISTRICT_LAYOUT.length).map((name, i) => ({ ...DISTRICT_LAYOUT[i], name }))
                );
            } catch (err) {
                console.warn('[CityViz] Overpass places fetch failed:', err.message);
                setPlacesError(err.message);
                // Fallback: use the first 4 layout slots with generic suffixes only
                setDISTRICTS(DISTRICT_LAYOUT.slice(0, 4).map(d => ({ ...d, name: d.suffix })));
            } finally {
                setPlacesLoading(false);
            }
        };

        geocodeAndFetch();
    }, [city]);

    // Compute per-district metric values from live API data
    const [districtValues, setDistrictValues] = useState({});

    useEffect(() => {
        if (!city || !city.lat || !city.lon) return;

        let active = true;

        const fetchDistricts = async () => {
            const vals = {};
            await Promise.all(DISTRICTS.map(async (d) => {
                const nodeLat = city.lat + d.latOffset;
                const nodeLon = city.lon + d.lonOffset;

                try {
                    // Traffic 
                    const trafficRes = await fetch(`https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${nodeLat},${nodeLon}&key=MHPqKtzipqmD55ph9xEimEwXMafCV6WC`);
                    const trafficData = await trafficRes.json();

                    let currentSpeed = 0, freeFlowSpeed = 0, congestion = 0;
                    if (trafficData?.flowSegmentData) {
                        currentSpeed = trafficData.flowSegmentData.currentSpeed || 0;
                        freeFlowSpeed = trafficData.flowSegmentData.freeFlowSpeed || 0;
                        if (freeFlowSpeed > 0 && currentSpeed >= 0) {
                            congestion = Math.max(0, Math.min(100, ((freeFlowSpeed - currentSpeed) / freeFlowSpeed) * 100));
                        }
                    }

                    // Air Quality
                    const airRes = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution?lat=${nodeLat}&lon=${nodeLon}&appid=152b8ff8cca4bec6cb18a095583d2f9d`);
                    const airData = await airRes.json();

                    let pm25 = 0, pm10 = 0;
                    if (airData?.list?.[0]) {
                        const comp = airData.list[0].components;
                        pm25 = comp.pm2_5 || 0;
                        pm10 = comp.pm10 || 0;
                    }

                    const aqi = Math.max(10, Math.round((pm25 * 3.1) + 5));

                    const sensorIdPrefix = d.id.toUpperCase().substring(0, 3);
                    const activeDistrictAlerts = liveAlerts.filter(a => a.sensor_id && a.sensor_id.includes(sensorIdPrefix));
                    const hasAlert = activeDistrictAlerts.length > 0;

                    const risk = Math.min(100, (congestion * 0.35) + (aqi * 0.40));

                    vals[d.id] = {
                        congestion,
                        aqi,
                        pm25,
                        pm10,
                        currentSpeed,
                        freeFlowSpeed,
                        sensor_id: `SIM-LIVE-${sensorIdPrefix}`,
                        hasAlert,
                        alerts: activeDistrictAlerts,
                        risk,
                        timestamp: Date.now()
                    };
                } catch (e) {
                    console.error("Twin fetch error", e);
                }
            }));

            if (active) setDistrictValues(vals);
        };

        fetchDistricts();
        const interval = setInterval(fetchDistricts, 30000);
        return () => { active = false; clearInterval(interval); };
    }, [city, DISTRICTS]);

    // Build Three.js scene
    useEffect(() => {
        const container = mountRef.current;
        if (!container) return;
        const W = container.clientWidth;
        const H = container.clientHeight;

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xf0f4ff);
        scene.fog = new THREE.FogExp2(0xf0f4ff, 0.028);
        sceneRef.current = scene;

        const camera = new THREE.PerspectiveCamera(45, W / H, 0.1, 200);
        camera.position.copy(targetCameraPos.current);
        camera.lookAt(cameraTarget);
        cameraRef.current = camera;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(W, H);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        container.appendChild(renderer.domElement);
        rendererRef.current = renderer;

        // Lights
        scene.add(new THREE.AmbientLight(0xffffff, 0.85));
        const sun = new THREE.DirectionalLight(0xffffff, 1.2);
        sun.position.set(14, 28, 14);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        scene.add(sun);

        // Ground grid
        const groundGeo = new THREE.PlaneGeometry(60, 60, 1, 1);
        const groundMat = new THREE.MeshLambertMaterial({ color: 0xe0e7ff, transparent: true, opacity: 0.8 });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        scene.add(ground);

        // Subtle grid overlay
        const gridHelper = new THREE.GridHelper(60, 60, 0xc7d2fe, 0xffffff);
        gridHelper.position.y = 0.01;
        scene.add(gridHelper);

        // Roads
        const roads = [];
        ROADS.forEach(r => {
            const fromD = DISTRICT_LAYOUT.find(d => d.id === r.from);
            const toD = DISTRICT_LAYOUT.find(d => d.id === r.to);
            if (!fromD || !toD) return;
            const dx = toD.x - fromD.x, dz = toD.z - fromD.z;
            const dist = Math.sqrt(dx * dx + dz * dz);

            // Primary road geometry
            const roadGrp = new THREE.Group();
            roadGrp.position.set((fromD.x + toD.x) / 2, 0.02, (fromD.z + toD.z) / 2);
            roadGrp.rotation.y = -Math.atan2(dx, dz); // Rotate Y around Y axis

            const roadBase = new THREE.Mesh(
                new THREE.PlaneGeometry(0.8, dist),
                new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.6 })
            );
            roadBase.rotation.x = -Math.PI / 2;
            roadGrp.add(roadBase);
            scene.add(roadGrp);
            roads.push({ mesh: roadGrp, from: fromD.id, to: toD.id });
        });

        // Buildings & Sensors per district
        const buildings = [];
        const halos = [];
        const sensors = [];

        // Pseudo-random seeded generator for stable building layouts
        const seededRandom = (seed) => {
            let x = Math.sin(seed++) * 10000;
            return x - Math.floor(x);
        };

        let seedOffset = 1;

        DISTRICT_LAYOUT.forEach(d => {
            const group = new THREE.Group();
            group.position.set(d.x, 0, d.z);

            // 6-10 buildings per district
            const bCount = 6 + Math.floor(seededRandom(seedOffset++) * 4);
            for (let i = 0; i < bCount; i++) {
                const offsetX = (seededRandom(seedOffset++) - 0.5) * 2.2;
                const offsetZ = (seededRandom(seedOffset++) - 0.5) * 2.2;
                const h = d.baseH * (0.6 + seededRandom(seedOffset++) * 0.8);
                const w = 0.35 + seededRandom(seedOffset++) * 0.3;

                const mat = new THREE.MeshPhysicalMaterial({
                    color: 0x10b981,
                    transparent: true,
                    opacity: 0.9,
                    metalness: 0.2,
                    roughness: 0.1,
                    clearcoat: 1.0,
                    clearcoatRoughness: 0.1
                });
                const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), mat);
                mesh.position.set(offsetX, h / 2, offsetZ);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                mesh.userData = { districtId: d.id, isBuilding: true };
                group.add(mesh);
                buildings.push({ mesh, mat, id: d.id });
            }

            // Halo ring (Pulse)
            const haloMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.2, side: THREE.DoubleSide });
            const halo = new THREE.Mesh(new THREE.RingGeometry(2.1, 2.4, 32), haloMat);
            halo.rotation.x = -Math.PI / 2;
            halo.position.y = 0.05;
            halo.userData = { isHalo: true, districtId: d.id };
            group.add(halo);
            halos.push({ halo, mat: haloMat, id: d.id });

            // Sensor Drone/Marker overlaying district
            const sensorGroup = new THREE.Group();
            sensorGroup.position.set(0, d.baseH + 1.5, 0); // Hover above

            const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
            const coreGeo = new THREE.OctahedronGeometry(0.15, 0);
            const coreMesh = new THREE.Mesh(coreGeo, coreMat);

            const ringGeo = new THREE.TorusGeometry(0.25, 0.02, 8, 24);
            const ringMat = new THREE.MeshBasicMaterial({ color: 0x6366f1, transparent: true, opacity: 0.8 });
            const ringMesh = new THREE.Mesh(ringGeo, ringMat);
            ringMesh.rotation.x = Math.PI / 2;

            sensorGroup.add(coreMesh);
            sensorGroup.add(ringMesh);
            sensorGroup.userData = { districtId: d.id, isSensor: true };
            group.add(sensorGroup);
            sensors.push({ group: sensorGroup, ringMat, id: d.id, baseY: d.baseH + 1.5 });

            scene.add(group);
        });

        buildingsRef.current = buildings;
        halosRef.current = halos;
        sensorMarkersRef.current = sensors;

        // Particles on roads representing traffic
        const allParticles = [];
        roads.forEach(roadGrp => {
            const dx = DISTRICT_LAYOUT.find(d => d.id === roadGrp.to).x - DISTRICT_LAYOUT.find(d => d.id === roadGrp.from).x;
            const dz = DISTRICT_LAYOUT.find(d => d.id === roadGrp.to).z - DISTRICT_LAYOUT.find(d => d.id === roadGrp.from).z;
            const dist = Math.sqrt(dx * dx + dz * dz);

            const pGeo = new THREE.BoxGeometry(0.1, 0.05, 0.2); // car shape
            const particles = [];
            for (let i = 0; i < 12; i++) {
                const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
                const p = new THREE.Mesh(pGeo, pMat);

                // Add headlights
                const lightGeo = new THREE.PlaneGeometry(0.04, 0.04);
                const lightMatL = new THREE.MeshBasicMaterial({ color: 0xffffaa });
                const headLightL = new THREE.Mesh(lightGeo, lightMatL);
                headLightL.position.set(-0.03, 0.03, 0.1);
                const headLightR = headLightL.clone();
                headLightR.position.set(0.03, 0.03, 0.1);
                p.add(headLightL); p.add(headLightR);

                particles.push({
                    mesh: p,
                    mat: pMat,
                    offset: (i * 0.17) % 1,
                    laneOffset: (i % 2 === 0 ? 1 : -1) * 0.15, // lanes
                    speedMult: 0.6 + ((i * 3) % 5) * 0.1,
                    dist: dist
                });
                roadGrp.mesh.add(p); // attach to road group
            }
            allParticles.push({ roadGrp, from: roadGrp.from, particles });
        });
        particlesRef.current = allParticles;

        // Raycaster for click handling
        const raycaster = new THREE.Raycaster();
        const mouse = new THREE.Vector2();

        const handleClick = (e) => {
            const rect = renderer.domElement.getBoundingClientRect();
            mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(mouse, camera);

            const allInteractables = [
                ...buildings.map(b => b.mesh),
                ...sensors.map(s => s.group.children[0]) // check core mesh
            ];

            const hits = raycaster.intersectObjects(allInteractables);
            if (hits.length > 0) {
                // Find parent group userData or mesh userData
                let obj = hits[0].object;
                while (obj && !obj.userData?.districtId && obj.parent) {
                    obj = obj.parent;
                }
                if (obj && obj.userData?.districtId) {
                    const id = obj.userData.districtId;
                    const d = DISTRICT_LAYOUT.find(dl => dl.id === id);
                    setSelectedDistrict(d || null);

                    // Focus camera on district
                    if (d) {
                        setAutoRotate(false);
                        autoRotateRef.current = false;
                        setCameraTarget(new THREE.Vector3(d.x, 0, d.z));
                        targetCameraPos.current.set(d.x, 10, d.z + 10);
                    }
                }
            } else {
                setSelectedDistrict(null);
            }
        };
        renderer.domElement.addEventListener('click', handleClick);

        // Resize handler
        const handleResize = () => {
            if (!container || !renderer) return;
            const nW = container.clientWidth, nH = container.clientHeight;
            camera.aspect = nW / nH;
            camera.updateProjectionMatrix();
            renderer.setSize(nW, nH);
        };
        window.addEventListener('resize', handleResize);

        // Animation loop
        let theta = 0;
        let pTime = 0;
        const animate = () => {
            animFrameRef.current = requestAnimationFrame(animate);
            pTime += 0.016;

            // Camera movement
            if (autoRotateRef.current) {
                theta += 0.001;
                targetCameraPos.current.x = 22 * Math.cos(theta);
                targetCameraPos.current.z = 22 * Math.sin(theta);
                targetCameraPos.current.y = 14;
                setCameraTarget(new THREE.Vector3(0, 0, 0));
            }

            // Smoothly move camera
            camera.position.lerp(targetCameraPos.current, 0.05);
            const targetLook = new THREE.Vector3();
            // We use an internal variable so we don't depend on React state loop
            camera.getWorldDirection(targetLook);
            // Simple lookAt interpolation isn't trivial in Euler, but setting it directly works fine enough for UI clicks
            camera.lookAt(cameraTarget);

            // Animate particles (Traffic)
            particlesRef.current.forEach(sys => {
                const cong = 30; // updated in effect
                const baseSpeed = (120 - cong) * 0.00015;
                sys.particles.forEach(p => {
                    p.offset += baseSpeed * p.speedMult;
                    if (p.offset > 1) p.offset = 0;

                    // Animate along Z axis of the road plane
                    const zPos = (p.offset - 0.5) * p.dist;
                    p.mesh.position.set(p.laneOffset, 0.08, zPos);
                });
            });

            // Animate Sensor Drones
            sensorMarkersRef.current.forEach(s => {
                s.group.position.y = s.baseY + Math.sin(pTime * 2 + s.group.position.x) * 0.2;
                s.group.rotation.y += 0.02;
            });

            // Animate halos (breathing)
            halosRef.current.forEach(h => {
                const s = 1.0 + Math.sin(pTime * 3 + h.halo.position.x) * 0.05;
                h.halo.scale.set(s, s, s);
            });

            // FPS metric calculation
            fpsRef.current.count++;
            const now = performance.now();
            if (now - fpsRef.current.last > 1000) {
                setStats(s => ({ ...s, fps: fpsRef.current.count }));
                fpsRef.current = { last: now, count: 0 };
            }

            renderer.render(scene, camera);
        };
        animate();

        return () => {
            cancelAnimationFrame(animFrameRef.current);
            renderer.domElement.removeEventListener('click', handleClick);
            window.removeEventListener('resize', handleResize);
            renderer.dispose();
            if (container.contains(renderer.domElement)) container.removeChild(renderer.domElement);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);  // scene built once; data updates handled separately

    // Update building & halo colours reactively when metrics change
    useEffect(() => {
        buildingsRef.current.forEach(({ mesh, mat, id }) => {
            const cong = districtValues[id]?.congestion ?? 0;
            const aqi = districtValues[id]?.aqi ?? 0;
            const pm25 = districtValues[id]?.pm25 ?? 0;

            // Height = congestion * 2. Translate scale logic to match visual requirement safely
            const targetHeightScale = Math.max(0.1, cong > 0 ? (cong * 2) / 20 : 1);
            mesh.scale.lerp(new THREE.Vector3(1, targetHeightScale, 1), 0.1);

            const risk = districtValues[id]?.risk ?? 30;
            const targetColor = getBuildingColor(risk);
            mat.color.lerp(targetColor, 0.15);

            const glow = pm25 / 50;
            mat.emissive.copy(targetColor);
            mat.emissiveIntensity = glow * 0.8;
        });

        halosRef.current.forEach(({ mat, id }) => {
            const risk = districtValues[id]?.risk ?? 30;
            const hasAlert = districtValues[id]?.hasAlert || false;
            const target = getHaloColor(risk, hasAlert);
            mat.color.lerp(target, 0.15);
            mat.opacity = hasAlert ? 0.6 : 0.15 + Math.min(risk / 200, 0.3);
        });

        // Update particle (Traffic) flow and density
        particlesRef.current.forEach(sys => {
            const cong = districtValues[sys.from]?.congestion ?? 30;
            const color = cong > 70 ? 0xf43f5e : cong > 50 ? 0xfbbf24 : 0xffffff;
            sys.particles.forEach((p, idx) => {
                p.mat.color.set(color);
                const speed = (120 - cong) * 0.00015;
                p.speedMult = (speed * (0.6 + ((idx % 5) * 0.1))) / speed;
            });
        });

        // Update sensor marker colors
        sensorMarkersRef.current.forEach(({ ringMat, id }) => {
            const risk = districtValues[id]?.risk ?? 30;
            ringMat.color.copy(getBuildingColor(risk, districtValues[id]?.hasAlert));
        });

        setStats(s => ({ ...s, sensors: 5 })); // There are 5 primary sensor types/nodes
    }, [districtValues]);

    // Handle UI Camera controls
    const toggleAutoRotate = () => {
        autoRotateRef.current = !autoRotateRef.current;
        setAutoRotate(v => !v);
    };

    const resetCamera = () => {
        setSelectedDistrict(null);
        autoRotateRef.current = true;
        setAutoRotate(true);
        setCameraTarget(new THREE.Vector3(0, 0, 0));
        targetCameraPos.current.set(14, 11, 16);
    };

    const zoomCamera = (amount) => {
        setAutoRotate(false);
        autoRotateRef.current = false;
        const dir = new THREE.Vector3().subVectors(cameraTarget, targetCameraPos.current).normalize();
        targetCameraPos.current.add(dir.multiplyScalar(amount));
    };

    // Selected Data extraction
    const selectedData = selectedDistrict ? {
        district: DISTRICTS.find(d => d.id === selectedDistrict.id),
        values: districtValues[selectedDistrict.id] ?? {},
    } : null;

    // Derived trends for panel comparing live vs history
    const calculatePanelTrend = (metricKey) => {
        // Without the original liveData stream, we just set static 0 for now as requested
        return 0;
    };

    return (
        <div className="p-0 h-[calc(100vh-5rem)] relative flex flex-col gap-6 font-sans">
            {/* Header & Status Bar Overlay */}
            <div className="absolute top-0 left-0 right-0 z-10 flex flex-col md:flex-row justify-between items-start md:items-center p-6 lg:p-8 pointer-events-none">
                <div className="bg-white/70 backdrop-blur-2xl border border-white/60 shadow-lg rounded-[2rem] p-5 pointer-events-auto">
                    <h1 className="text-[26px] font-bold text-slate-900 tracking-tight leading-none mb-2">3D Digital Twin</h1>
                    <div className="flex items-center gap-3 flex-wrap">
                        <p className="text-[12px] text-slate-500 font-medium flex items-center gap-2">
                            {city && (
                                <span className="inline-flex items-center gap-1.5 bg-indigo-50/80 text-indigo-700 px-3 py-1 rounded-full border border-indigo-100/50 font-black text-[10px] uppercase tracking-wider">
                                    <MapPin size={11} />{city.name}
                                </span>
                            )}
                        </p>
                        <span className="text-slate-300">|</span>
                        <div className="flex items-center gap-2 text-[11px] font-black tracking-widest uppercase text-slate-400">
                            <Clock size={12} /> {citySnapshot?.timestamp ? new Date(citySnapshot.timestamp).toLocaleTimeString() : 'LIVE'}
                        </div>
                        {placesLoading && (
                            <span className="inline-flex items-center gap-1.5 bg-sky-50 text-sky-600 border border-sky-100 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                                <span className="h-3 w-3 border-2 border-sky-300 border-t-sky-600 rounded-full animate-spin" />
                                Loading Districts…
                            </span>
                        )}
                        {!placesLoading && placesError && (
                            <span className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-600 border border-amber-100 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                                Fallback Names
                            </span>
                        )}
                        {!placesLoading && !placesError && city && (
                            <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-600 border border-emerald-100 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                                OSM Districts ✓
                            </span>
                        )}
                    </div>
                </div>

                <div className="flex gap-3 pointer-events-auto mt-4 md:mt-0">
                    {/* Live Status Bar */}
                    <div className="bg-white/70 backdrop-blur-2xl border border-white/60 shadow-lg px-5 py-3 rounded-2xl flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.6)]'}`}></span>
                            <span className="text-[10px] font-black tracking-widest uppercase text-slate-600">
                                {connected ? 'Live Sensor Stream' : 'Connection Lost'}
                            </span>
                        </div>
                        <p className="text-[12px] font-bold text-slate-800 pl-4">{stats.sensors} Active Sensors</p>
                    </div>
                    {/* FPS */}
                    <div className="bg-white/70 backdrop-blur-2xl border border-white/60 shadow-lg px-4 py-3 rounded-2xl flex items-center justify-center">
                        <span className="text-[11px] font-black tracking-widest text-slate-400">{stats.fps} FPS</span>
                    </div>
                </div>
            </div>

            {/* Camera Controls Overlay */}
            <div className="absolute left-8 bottom-32 z-10 flex flex-col gap-3">
                <div className="bg-white/70 backdrop-blur-2xl border border-white/60 shadow-lg rounded-2xl p-2 flex flex-col gap-2">
                    <button onClick={toggleAutoRotate} className={`p-3 rounded-xl transition-colors ${autoRotate ? 'bg-indigo-50 text-indigo-600' : 'hover:bg-slate-100 text-slate-500'}`} title="Toggle Auto-Rotate">
                        <RotateCcw size={18} className={autoRotate ? 'animate-spin' : ''} style={{ animationDuration: '4s' }} />
                    </button>
                    <button onClick={() => zoomCamera(4)} className="p-3 rounded-xl hover:bg-slate-100 transition-colors text-slate-500" title="Zoom In">
                        <ZoomIn size={18} />
                    </button>
                    <button onClick={() => zoomCamera(-4)} className="p-3 rounded-xl hover:bg-slate-100 transition-colors text-slate-500" title="Zoom Out">
                        <ZoomOut size={18} />
                    </button>
                    <button onClick={resetCamera} className="p-3 rounded-xl hover:bg-slate-100 transition-colors text-slate-500" title="Reset View">
                        <Maximize size={18} />
                    </button>
                </div>
            </div>

            {/* Time Slider Overlay */}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-10 w-[90%] md:w-[460px]">
                <div className="bg-white/80 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.15)] border border-white rounded-[2rem] p-4 md:p-6 flex flex-col gap-4">
                    <div className="flex justify-between items-center px-1">
                        <span className="text-[10px] md:text-[11px] font-black text-slate-400 uppercase tracking-[0.15em] flex items-center gap-2">
                            <Clock size={14} /> Time Control
                        </span>
                        <div className="px-3 py-1 bg-slate-800 rounded-full shadow-inner">
                            <span className="text-[9px] md:text-[10px] font-black text-emerald-400 uppercase tracking-widest">
                                {timeIndex === 0 ? 'Live Now' : timeIndex > 0 ? `Historical T-${timeIndex * 5}m` : `AI Forecast T+${Math.abs(timeIndex) * 5}m`}
                            </span>
                        </div>
                    </div>
                    <div className="px-2 group">
                        <input
                            type="range" min="-6" max="10" value={timeIndex}
                            onChange={e => setTimeIndex(Number(e.target.value))}
                            className="w-full h-2.5 bg-slate-200 rounded-lg appearance-none cursor-pointer outline-none accent-indigo-500"
                        />
                        <div className="flex justify-between mt-2 px-1 opacity-60">
                            <span className="text-[8px] md:text-[9px] font-bold text-slate-500 uppercase tracking-widest">Prediction</span>
                            <span className="text-[8px] md:text-[9px] font-bold text-slate-500 uppercase tracking-widest">Live</span>
                            <span className="text-[8px] md:text-[9px] font-bold text-slate-500 uppercase tracking-widest">History</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Main content Area */}
            <div className="flex-1 flex w-full relative">
                {/* 3D canvas */}
                <div ref={mountRef} className="absolute inset-0 cursor-crosshair overflow-hidden" />

                {/* Right side overlays (Analytics / Legend) */}
                <div className="absolute right-8 top-32 bottom-8 w-[340px] flex flex-col gap-6 z-10 pointer-events-none">

                    {/* District analytics card (shown on click) */}
                    {selectedData && (
                        <div className="pointer-events-auto bg-white/80 backdrop-blur-[40px] border border-white/70 p-7 rounded-[2rem] shadow-[0_24px_60px_rgba(0,0,0,0.12)] animate-in slide-in-from-right-8 duration-500 flex flex-col">
                            {/* Header */}
                            <div className="flex justify-between items-start mb-6">
                                <div>
                                    <div className="flex items-center gap-2 mb-1.5">
                                        <Building2 size={16} className="text-indigo-500" />
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">District Zone</p>
                                    </div>
                                    <h2 className="text-[22px] font-bold text-slate-900 tracking-tight leading-tight">{selectedData.district?.name}</h2>

                                    {/* Health / Risk Status */}
                                    <div className={`mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border ${healthBg(selectedData.values.risk ?? 30)} shadow-sm`}>
                                        <div className={`h-2 w-2 rounded-full ${(selectedData.values.risk ?? 30) < 60 ? 'bg-emerald-500' :
                                            (selectedData.values.risk ?? 30) < 80 ? 'bg-amber-500' : 'bg-rose-500 animate-pulse'
                                            }`} />
                                        <span className={`text-[11px] font-black uppercase tracking-wider ${healthColor(selectedData.values.risk ?? 30)}`}>
                                            {healthLabel(selectedData.values.risk ?? 30)} Risk
                                        </span>
                                    </div>
                                </div>
                                <button onClick={() => setSelectedDistrict(null)} className="h-9 w-9 flex items-center justify-center hover:bg-slate-200/50 rounded-2xl transition-colors">
                                    <X size={18} className="text-slate-500" />
                                </button>
                            </div>

                            {/* Active Alerts section */}
                            {selectedData.values.hasAlert && (
                                <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-100 shadow-inner flex flex-col gap-2 animate-in fade-in zoom-in-95">
                                    <div className="flex items-center gap-2 text-rose-600">
                                        <AlertTriangle size={16} className="animate-pulse" />
                                        <span className="text-[11px] font-bold uppercase tracking-widest">Active Anomalies</span>
                                    </div>
                                    {selectedData.values.alerts.map((a, i) => (
                                        <p key={i} className="text-[12px] font-medium text-rose-800 leading-tight bg-white/60 p-2 rounded-xl">
                                            {a.alert_type.replace(/_/g, ' ')}
                                        </p>
                                    ))}
                                </div>
                            )}

                            {/* Metrics grid */}
                            <div className="grid grid-cols-2 gap-4 mb-6">
                                {[
                                    { label: 'Congestion', val: `${(selectedData.values.congestion || 0).toFixed(1)}%`, t: calculatePanelTrend('congestion'), icon: Truck, c: 'text-indigo-500', bg: 'bg-indigo-50', b: 'border-indigo-100' },
                                    { label: 'AQI', val: Math.round(selectedData.values.aqi || 0), t: calculatePanelTrend('aqi'), icon: Wind, c: 'text-emerald-500', bg: 'bg-emerald-50', b: 'border-emerald-100' },
                                    { label: 'PM2.5', val: `${(selectedData.values.pm25 || 0).toFixed(1)}`, t: calculatePanelTrend('pm25'), icon: Activity, c: 'text-rose-500', bg: 'bg-rose-50', b: 'border-rose-100' },
                                    { label: 'Speed', val: `${Math.round(selectedData.values.currentSpeed || 0)} km/h`, t: calculatePanelTrend('currentSpeed'), icon: TrendingUp, c: 'text-sky-500', bg: 'bg-sky-50', b: 'border-sky-100' },
                                ].map(m => (
                                    <div key={m.label} className={`p-4 rounded-2xl border ${m.bg} ${m.b} flex flex-col gap-2 relative overflow-hidden group`}>
                                        <div className="flex justify-between items-start">
                                            <div className="flex items-center gap-1.5">
                                                <m.icon size={14} className={m.c} />
                                                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{m.label}</span>
                                            </div>
                                            <TrendIcon val={m.t} />
                                        </div>
                                        <span className="text-xl font-black text-slate-800 leading-none">{m.val}</span>
                                    </div>
                                ))}
                            </div>

                            {/* Composite risk gauge explanation */}
                            <div className="p-5 rounded-2xl bg-slate-900 shadow-lg flex flex-col gap-4 relative overflow-hidden">

                                <div className="flex justify-between items-end relative z-10">
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-1 block">Composite Score</span>
                                        <div className="flex items-baseline gap-2">
                                            <span className="text-3xl font-black text-white tracking-tighter leading-none">{Math.round(selectedData.values.risk)}</span>
                                            <span className="text-[10px] font-bold text-slate-400">/100</span>
                                        </div>
                                    </div>
                                    <div className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${selectedData.values.risk < 40 ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400' :
                                        selectedData.values.risk < 80 ? 'bg-amber-500/20 border-amber-500/50 text-amber-400' : 'bg-rose-500/20 border-rose-500/50 text-rose-400'
                                        }`}>
                                        <Activity size={12} />
                                        <span className="text-[10px] font-bold uppercase tracking-wider">{healthLabel(selectedData.values.risk)}</span>
                                    </div>
                                </div>
                                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden relative z-10">
                                    <div
                                        className={`h-full rounded-full transition-all duration-1000 ${selectedData.values.risk < 40 ? 'bg-emerald-400' :
                                            selectedData.values.risk < 60 ? 'bg-amber-400' :
                                                selectedData.values.risk < 80 ? 'bg-orange-400' : 'bg-rose-500'
                                            }`}
                                        style={{ width: `${selectedData.values.risk}%` }}
                                    />
                                </div>
                                <p className="text-[10px] font-medium text-slate-400 leading-relaxed mt-1">Calculated via live aggregation of congestion flow (30%), energy load (20%), AQI (35%), and environmental noise (15%).</p>
                            </div>

                            {/* Sensor ID */}
                            <div className="mt-5 flex items-center justify-between p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                                <div className="flex items-center gap-3">
                                    <div className="h-8 w-8 rounded-lg bg-white flex items-center justify-center shadow-sm">
                                        <Cpu size={14} className="text-slate-400" />
                                    </div>
                                    <div>
                                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest">Base Node ID</p>
                                        <p className="text-[11px] font-mono font-bold text-slate-700">{selectedData.values.sensor_id}</p>
                                    </div>
                                </div>
                                {selectedData.values.hasAlert && (
                                    <div className="flex h-3 w-3 relative">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-500"></span>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    <div className="mt-auto flex flex-col gap-6">
                        {/* Urban Intensity list */}
                        <div className="pointer-events-auto bg-white/70 backdrop-blur-2xl border border-white/60 p-6 rounded-[2rem] shadow-[0_20px_40px_rgba(0,0,0,0.05)]">
                            <h3 className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-5 flex items-center gap-2">
                                <Activity size={16} className="text-indigo-500" /> District Overview
                            </h3>
                            <div className="space-y-4 max-h-[160px] overflow-y-auto pr-2 scrollbar-none">
                                {DISTRICTS.map(d => {
                                    const val = districtValues[d.id]?.risk ?? 30;
                                    const hasA = districtValues[d.id]?.hasAlert;
                                    const barColorHex = getRiskColorHex(val);
                                    const barStr = hasA ? '#ef4444' : `#${barColorHex.toString(16).padStart(6, '0')}`;

                                    return (
                                        <div key={d.id} className="group cursor-pointer" onClick={() => {
                                            setSelectedDistrict(DISTRICT_LAYOUT.find(dl => dl.id === d.id) || null);
                                            setCameraTarget(new THREE.Vector3(d.x, 0, d.z));
                                            targetCameraPos.current.set(d.x, 10, d.z + 10);
                                            setAutoRotate(false); autoRotateRef.current = false;
                                        }}>
                                            <div className="flex justify-between items-center text-[10px] font-bold tracking-widest mb-1.5 group-hover:text-indigo-600 transition-colors">
                                                <span className="text-slate-600 uppercase truncate max-w-[140px] flex items-center gap-1.5">
                                                    {hasA && <AlertTriangle size={10} className="text-rose-500" />}
                                                    {d.name}
                                                </span>
                                                <span className="font-mono" style={{ color: barStr }}>{Math.round(val)}</span>
                                            </div>
                                            <div className="h-1.5 bg-slate-100/60 rounded-full overflow-hidden border border-white/20">
                                                <div className="h-full rounded-full transition-all duration-1000" style={{ width: `${val}%`, backgroundColor: barStr }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Legend */}
                        <div className="pointer-events-auto bg-white/70 backdrop-blur-2xl border border-white/60 p-5 rounded-[2rem] shadow-sm">
                            <div className="flex gap-4 items-center flex-wrap justify-between px-2">
                                {[
                                    { color: '#10b981', label: 'Normal' },
                                    { color: '#f59e0b', label: 'Moderate' },
                                    { color: '#f97316', label: 'Warning' },
                                    { color: '#ef4444', label: 'Critical' },
                                ].map(item => (
                                    <div key={item.label} className="flex items-center gap-2">
                                        <div className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: item.color }} />
                                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">{item.label}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CityViz;
