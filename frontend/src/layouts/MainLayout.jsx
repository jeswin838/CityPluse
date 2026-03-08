import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Topbar from '../components/Topbar';

const MainLayout = ({ onLogout, user }) => {
    return (
        <div className="flex flex-col md:flex-row h-screen w-full overflow-hidden bg-slate-50 relative">
            {/* Soft Pastel Background Blobs */}
            <div className="orb orb-1" />
            <div className="orb orb-2" />
            <div className="orb orb-3" />
            <div className="orb orb-4" />
            <div className="orb orb-5" />

            <Sidebar onLogout={onLogout} user={user} />

            <div className="flex-1 flex flex-col min-w-0 h-full p-4 md:p-8 md:pl-4 gap-4 md:gap-8 pb-20 md:pb-8">
                <Topbar onLogout={onLogout} user={user} />

                {/* Main Content Area */}
                <main className="flex-1 overflow-x-hidden overflow-y-auto pb-8 rounded-3xl">
                    <div className="h-full w-full animate-in fade-in duration-700">
                        <Outlet />
                    </div>
                </main>
            </div>
        </div>
    );
};

export default MainLayout;
