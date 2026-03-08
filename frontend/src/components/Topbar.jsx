import React, { useState, useEffect, useRef } from 'react';
import { Bell, Search, User, MapPin, Building2, Loader2, LogOut, Navigation, X, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCity } from '../context/CityContext';

const Topbar = ({ onLogout, user }) => {
    const { city, changeCity, locateMe, locating, locationError } = useCity();
    const [query, setQuery] = useState('');
    const [isFocused, setIsFocused] = useState(false);
    const [cityResults, setCityResults] = useState([]);
    const [searching, setSearching] = useState(false);
    const [showUserMenu, setShowUserMenu] = useState(false);
    const navigate = useNavigate();
    const searchTimeout = useRef(null);
    const inputRef = useRef(null);
    const dropdownRef = useRef(null);

    // ── City search via Nominatim (debounced 400ms) ───────────────────────────
    useEffect(() => {
        if (!query || query.trim().length < 2) {
            setCityResults([]);
            return;
        }

        clearTimeout(searchTimeout.current);
        searchTimeout.current = setTimeout(async () => {
            setSearching(true);
            try {
                // NOTE: No `featuretype` filter — broader results for all city types
                const res = await fetch(
                    `https://nominatim.openstreetmap.org/search` +
                    `?q=${encodeURIComponent(query.trim())}` +
                    `&format=json&limit=8&addressdetails=1`
                );
                const data = await res.json();

                // Prefer cities/towns/villages; de-duplicate by name+country
                const seen = new Set();
                const cities = data
                    .filter(item => {
                        const cl = item.class;
                        const tp = item.type;
                        return (
                            cl === 'place' ||
                            cl === 'boundary' ||
                            ['city', 'town', 'village', 'municipality', 'administrative', 'suburb'].includes(tp)
                        );
                    })
                    .map(item => {
                        const nameParts = item.display_name.split(',');
                        const name = nameParts[0].trim();
                        const country = item.address?.country || '';
                        return {
                            name,
                            fullName: item.display_name,
                            lat: parseFloat(parseFloat(item.lat).toFixed(6)),
                            lon: parseFloat(parseFloat(item.lon).toFixed(6)),
                            type: item.type,
                            country,
                        };
                    })
                    .filter(item => {
                        const key = `${item.name}|${item.country}`;
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    })
                    .slice(0, 6);

                setCityResults(cities);
            } catch {
                setCityResults([]);
            } finally {
                setSearching(false);
            }
        }, 400);

        return () => clearTimeout(searchTimeout.current);
    }, [query]);

    const handleSelectCity = (c) => {
        changeCity(c);
        setQuery('');
        setIsFocused(false);
        setCityResults([]);
    };

    const handleLocateMe = () => {
        setIsFocused(false);
        setCityResults([]);
        setQuery('');
        locateMe();
    };

    const handleClearQuery = () => {
        setQuery('');
        setCityResults([]);
        inputRef.current?.focus();
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            setIsFocused(false);
            setCityResults([]);
            inputRef.current?.blur();
        } else if (e.key === 'Enter' && cityResults.length > 0) {
            handleSelectCity(cityResults[0]);
        }
    };

    return (
        <div className="h-20 flex items-center justify-between px-2 md:px-8 liquid-card w-full gap-2">
            {/* ── Left: City info + Search ── */}
            <div className="flex items-center gap-2 md:gap-4 flex-1">
                {/* Current city badge with lat/lon */}
                {city ? (
                    <div className="flex flex-col gap-0.5 px-3 py-2 md:px-4 md:py-2.5 bg-indigo-50/70 rounded-xl md:rounded-2xl border border-indigo-100/80 min-w-0 md:min-w-[160px]">
                        <div className="flex items-center gap-1.5">
                            <MapPin className="h-3 w-3 text-indigo-500 flex-shrink-0" />
                            <p className="text-[10px] md:text-[12px] font-black text-slate-800 tracking-tight truncate max-w-[80px] md:max-w-[130px]">{city.name}</p>
                            {city.isCurrentLocation && (
                                <div className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse ml-0.5 flex-shrink-0" title="Current Location" />
                            )}
                        </div>
                        <p className="hidden md:block text-[9px] font-mono text-slate-400 pl-[18px] tracking-wide">
                            {city.lat.toFixed(4)}, {city.lon.toFixed(4)}
                        </p>
                        {city.country && (
                            <p className="hidden md:block text-[8px] font-bold text-indigo-400 uppercase tracking-widest pl-[18px]">{city.country}</p>
                        )}
                    </div>
                ) : (
                    /* Skeleton while locating */
                    <div className="flex flex-col gap-1.5 px-3 py-2 md:px-4 md:py-2.5 bg-slate-50/60 rounded-xl md:rounded-2xl border border-slate-100/80 min-w-0 md:min-w-[160px]">
                        <div className="flex items-center gap-1.5">
                            {locating
                                ? <Loader2 className="h-3 w-3 text-indigo-400 animate-spin flex-shrink-0" />
                                : <MapPin className="h-3 w-3 text-slate-300 flex-shrink-0" />
                            }
                            <p className="text-[9px] md:text-[11px] font-bold text-slate-400 truncate max-w-[80px] md:max-w-[130px]">
                                {locating ? 'Detecting…' : 'No city'}
                            </p>
                        </div>
                    </div>
                )}

                {/* Search input */}
                <div className="relative group z-50 flex-1 md:flex-none" ref={dropdownRef}>
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 group-focus-within:text-indigo-500 transition-colors pointer-events-none" />
                    <input
                        ref={inputRef}
                        type="text"
                        placeholder="Search any city…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => setTimeout(() => setIsFocused(false), 220)}
                        onKeyDown={handleKeyDown}
                        className="pl-11 pr-9 py-2.5 bg-slate-50/60 border border-slate-200/70 rounded-2xl focus:outline-none focus:border-indigo-400/50 focus:ring-4 focus:ring-indigo-500/8 text-[13px] w-full md:w-72 transition-all placeholder-slate-300 font-medium text-slate-700"
                        autoComplete="off"
                        spellCheck="false"
                    />
                    {searching && (
                        <Loader2 className="absolute right-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-indigo-400 animate-spin" />
                    )}
                    {query && !searching && (
                        <button
                            onMouseDown={(e) => { e.preventDefault(); handleClearQuery(); }}
                            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-500 transition-colors"
                            tabIndex={-1}
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>


                {/* ── Dropdown ── */}
                {isFocused && (
                    <div className="absolute top-full mt-2 left-0 min-w-[340px] bg-white/97 backdrop-blur-2xl shadow-[0_20px_60px_rgba(0,0,0,0.12)] border border-slate-100/60 rounded-2xl py-2 max-h-[380px] overflow-y-auto z-[9999]">

                        {/* Use Current Location */}
                        <div className="px-2 pb-1">
                            <button
                                onMouseDown={(e) => { e.preventDefault(); handleLocateMe(); }}
                                disabled={locating}
                                className="w-full px-4 py-3 hover:bg-indigo-50/70 rounded-xl flex items-center gap-3 transition-all group/loc disabled:opacity-60"
                            >
                                <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-indigo-100">
                                    {locating
                                        ? <Loader2 className="text-white h-4 w-4 animate-spin" />
                                        : <Navigation className="text-white h-4 w-4" />
                                    }
                                </div>
                                <div className="text-left flex-1">
                                    <p className="text-[13px] font-black text-slate-800 group-hover/loc:text-indigo-700 transition-colors leading-tight">
                                        Use Current Location
                                    </p>
                                    <p className="text-[10px] text-slate-400 mt-0.5">
                                        {locating ? 'Detecting your position…' : 'Auto-detect via GPS'}
                                    </p>
                                </div>
                                {locating && (
                                    <div className="h-2 w-2 rounded-full bg-indigo-400 animate-pulse" />
                                )}
                            </button>
                        </div>

                        {/* Location error */}
                        {locationError && (
                            <div className="mx-3 mb-2 px-3 py-2.5 bg-rose-50 border border-rose-100 rounded-xl flex items-start gap-2">
                                <AlertCircle size={13} className="text-rose-400 flex-shrink-0 mt-0.5" />
                                <p className="text-[10px] text-rose-600 font-medium leading-relaxed">{locationError}</p>
                            </div>
                        )}

                        {/* Divider */}
                        <div className="h-px bg-slate-100 mx-3 my-1.5" />

                        {/* Search results */}
                        {cityResults.length > 0 ? (
                            <div className="px-2">
                                <p className="px-3 py-1.5 text-[10px] font-black text-slate-300 uppercase tracking-[0.15em]">
                                    Search Results
                                </p>
                                {cityResults.map((c, i) => (
                                    <button
                                        key={i}
                                        onMouseDown={(e) => { e.preventDefault(); handleSelectCity(c); }}
                                        className="w-full px-3 py-3 hover:bg-slate-50/90 rounded-xl flex items-center gap-3 transition-all text-left group/city"
                                    >
                                        <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 border border-slate-200/60 flex items-center justify-center flex-shrink-0">
                                            <Building2 className="h-4 w-4 text-slate-400 group-hover/city:text-indigo-500 transition-colors" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-[13px] font-bold text-slate-800 truncate leading-tight group-hover/city:text-indigo-700 transition-colors">
                                                {c.name}
                                            </p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <p className="text-[10px] text-slate-400 truncate">{c.country}</p>
                                                <span className="text-slate-200">·</span>
                                                <p className="text-[9px] font-mono text-slate-300 flex-shrink-0">
                                                    {c.lat.toFixed(3)}, {c.lon.toFixed(3)}
                                                </p>
                                            </div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : query.trim().length >= 2 && !searching ? (
                            <div className="px-5 py-5 text-center">
                                <p className="text-[12px] text-slate-400 font-medium">
                                    No results for <span className="font-bold text-slate-600">"{query}"</span>
                                </p>
                                <p className="text-[10px] text-slate-300 mt-1">Try a different spelling or city name</p>
                            </div>
                        ) : searching ? (
                            <div className="px-5 py-4 text-center">
                                <p className="text-[11px] text-slate-400 font-medium flex items-center justify-center gap-2">
                                    <Loader2 size={12} className="animate-spin text-indigo-400" />
                                    Searching for "{query}"…
                                </p>
                            </div>
                        ) : (
                            <p className="px-5 py-3 text-[10px] text-slate-300 font-medium text-center">
                                Type to search any city worldwide
                            </p>
                        )}
                    </div>
                )}

                {/* Standalone Target Location Button */}
                <button
                    onClick={handleLocateMe}
                    disabled={locating}
                    className="hidden md:flex items-center justify-center h-10 w-10 bg-white/80 border border-slate-200 shadow-sm rounded-2xl text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-colors"
                    title="Return to My Location"
                >
                    {locating ? <Loader2 size={16} className="animate-spin" /> : <Navigation size={16} />}
                </button>
            </div>

            {/* ── Right: Utilities ── */}
            <div className="flex items-center gap-6">
                <div
                    className="relative cursor-pointer group p-2 rounded-xl hover:bg-slate-50 transition-colors"
                    onClick={() => navigate('/alerts')}
                >
                    <Bell className="h-5 w-5 text-slate-400 group-hover:text-indigo-500 transition-colors" />
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-indigo-500 rounded-full border-2 border-white" />
                </div>

                <div className="h-8 w-px bg-slate-100" />

                <div className="relative">
                    <div
                        onClick={() => setShowUserMenu(p => !p)}
                        className="flex items-center gap-4 cursor-pointer group"
                    >
                        <div className="text-right hidden md:block">
                            <p className="text-xs font-black text-slate-800 tracking-tight leading-none uppercase">{user?.name || 'Guest'}</p>
                            <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1">{user?.role || 'CityPulse'}</p>
                        </div>
                        <div className="h-10 w-10 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center group-hover:border-indigo-100 transition-colors shadow-sm">
                            <User className="h-5 w-5 text-indigo-400" />
                        </div>
                    </div>

                    {showUserMenu && (
                        <div className="absolute right-0 top-full mt-3 w-48 bg-white/96 backdrop-blur-xl border border-slate-100 shadow-2xl rounded-2xl overflow-hidden z-50 p-2 animate-in slide-in-from-top-2 duration-200">
                            <button
                                onClick={() => { setShowUserMenu(false); onLogout && onLogout(); }}
                                className="w-full px-4 py-3 text-[10px] font-black uppercase tracking-widest text-rose-500 hover:bg-rose-50 rounded-xl flex items-center gap-3 transition-colors"
                            >
                                <LogOut className="h-4 w-4" />
                                Sign Out
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div >
    );
};

export default Topbar;
