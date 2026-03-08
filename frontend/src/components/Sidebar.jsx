import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Map, BarChart2, Bell, Settings, LogOut, Globe, Box } from 'lucide-react';
import clsx from 'clsx';

const Sidebar = ({ onLogout, user }) => {
    const location = useLocation();

    // Shortened names for better mobile fitting
    const navItems = [
        { name: 'Dashboard', path: '/', icon: LayoutDashboard },
        { name: 'Map', path: '/map', icon: Map },
        { name: '3D View', path: '/viz', icon: Box },
        { name: 'Analytics', path: '/analytics', icon: BarChart2 },
        { name: 'Alerts', path: '/alerts', icon: Bell },
        ...(user?.role === 'admin' ? [{ name: 'Admin', path: '/admin', icon: Settings }] : []),
    ];

    return (
        <div className="w-full md:w-64 liquid-sidebar fixed bottom-0 left-0 right-0 z-[100] md:relative h-[72px] md:h-[calc(100vh-4rem)] md:m-8 md:mr-0 flex flex-row md:flex-col rounded-t-[24px] md:rounded-3xl shadow-[0_-15px_40px_rgba(0,0,0,0.08)] md:shadow-none bg-white md:bg-transparent overflow-hidden border-t-0 md:border-none pb-safe">
            {/* Logo */}
            <div className="hidden md:flex py-10 items-center px-8">
                <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-2xl flex items-center justify-center bg-indigo-50 border border-indigo-100 shadow-sm">
                        <Globe className="text-indigo-600 h-5 w-5" />
                    </div>
                    <div>
                        <p className="font-extrabold text-slate-900 text-xl tracking-tighter leading-none">CityPulse</p>
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">Smart OS</p>
                    </div>
                </div>
            </div>

            {/* Nav Items */}
            <nav className="flex-1 px-1 md:px-4 py-0 md:space-y-2 flex flex-row md:flex-col justify-around md:justify-start items-center w-full h-full md:h-auto overflow-x-auto hide-scrollbar">
                {navItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = location.pathname === item.path;

                    return (
                        <Link
                            key={item.name}
                            to={item.path}
                            className={clsx(
                                "flex flex-col md:flex-row items-center justify-center md:justify-start px-1 py-1 md:px-5 md:py-3 transition-all duration-300 flex-1 md:flex-none md:w-full h-full md:h-auto border-none outline-none relative group min-w-[56px] md:min-w-0 flex-shrink-0 md:flex-shrink",
                                isActive
                                    ? "text-indigo-600 md:shadow-sm md:border md:border-indigo-100/50 md:bg-indigo-50/40 md:rounded-2xl"
                                    : "text-slate-400 md:text-slate-500 hover:text-indigo-500 md:hover:bg-slate-100/40 md:hover:text-slate-800 md:hover:translate-x-1 md:rounded-2xl"
                            )}
                        >
                            {/* Mobile Active Indicator Line */}
                            {isActive && <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-indigo-500 rounded-b-full md:hidden" />}

                            <Icon size={18} className={clsx("mb-1 md:mb-0 md:mr-3 transition-transform duration-300", isActive ? "scale-110 md:scale-100 text-indigo-600" : "group-hover:scale-110 md:group-hover:scale-100")} />
                            <span className={clsx(
                                "text-[9px] md:text-xs text-center md:text-left leading-tight",
                                isActive ? "font-bold text-indigo-600" : "font-medium"
                            )}>
                                {item.name}
                            </span>
                            {item.name === '3D View' && (
                                <span className="hidden md:inline-flex ml-auto badge-liquid text-[#7c3aed]">
                                    NEW
                                </span>
                            )}
                        </Link>
                    );
                })}
            </nav>

            {/* Footer */}
            <div className="hidden md:block p-6 border-t border-slate-100/50">
                <button
                    onClick={onLogout}
                    className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-slate-400 hover:text-rose-500 hover:bg-rose-50/50 transition-all duration-300 font-bold text-xs"
                >
                    <LogOut size={16} />
                    <span>Logout</span>
                </button>
            </div>
        </div>
    );
};

export default Sidebar;
