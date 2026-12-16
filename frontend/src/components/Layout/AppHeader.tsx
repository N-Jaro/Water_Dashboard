import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Droplets,
  Map as MapIcon,
  FolderKanban,
  FileSpreadsheet,
  ShieldCheck,
  Smartphone,
  BookOpen,
  Menu,
  X,
} from "lucide-react";
import Logo from "../../assets/logo_circle.png";

const NAV_ITEMS = [
  { to: "/", label: "ภาพรวมแหล่งน้ำ", icon: Droplets, end: true },
  { to: "/map", label: "แผนที่ GIS", icon: MapIcon, end: false },
  { to: "/water-management", label: "ธนาคารโครงการ", icon: FolderKanban, end: false },
  { to: "/tambon", label: "ข้อมูลรายตำบล", icon: FileSpreadsheet, end: false },
];

export default function AppHeader() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  // Preserve geo filter query params across main analytics routes
  const keepSearch = (targetPath: string) => {
    if (!location.search) return targetPath;
    if (targetPath === "/admin" || targetPath === "/guide") return targetPath;
    return `${targetPath}${location.search}`;
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand */}
        <NavLink to={keepSearch("/")} className="flex items-center gap-3 min-w-0 group">
          <div className="w-9 h-9 rounded-xl bg-navy-900/5 border border-slate-200 p-1 flex items-center justify-center shrink-0 group-hover:border-hydro-500 transition">
            <img src={Logo} alt="Water Dashboard" className="w-full h-full object-contain rounded-lg" />
          </div>
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold text-navy-900 truncate leading-tight">
              ระบบสารสนเทศเพื่อจัดทำแผนน้ำระดับตำบล
            </div>
            <div className="text-[11px] text-slate-500 hidden sm:block truncate">
              Subdistrict Water Management Information System • v2.2
            </div>
          </div>
        </NavLink>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={keepSearch(item.to)}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? "bg-navy-900 text-white shadow-sm"
                      : "text-slate-600 hover:text-navy-900 hover:bg-slate-100"
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          <NavLink
            to="/guide"
            className={({ isActive }) =>
              `hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                isActive
                  ? "bg-navy-900 text-white border-navy-900"
                  : "bg-white text-slate-600 border-slate-200 hover:border-hydro-500 hover:text-navy-900"
              }`
            }
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>คู่มือ</span>
          </NavLink>

          <NavLink
            to="/field"
            className={({ isActive }) =>
              `hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                isActive
                  ? "bg-hydro-600 text-white border-hydro-600"
                  : "bg-hydro-50 text-hydro-700 border-hydro-200 hover:bg-hydro-600 hover:text-white"
              }`
            }
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>เก็บข้อมูลภาคสนาม</span>
          </NavLink>

          <NavLink
            to="/admin"
            className={({ isActive }) =>
              `hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                isActive
                  ? "bg-navy-900 text-white border-navy-900"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:border-navy-900 hover:text-navy-900"
              }`
            }
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>จัดการข้อมูล</span>
          </NavLink>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
            aria-label="เปิดเมนู"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Nav (Overlay — does not push page down) */}
      {mobileOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 top-16 z-40 bg-slate-900/25 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="lg:hidden absolute left-0 right-0 top-16 z-50 border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-xl">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={keepSearch(item.to)}
                  end={item.end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      isActive
                        ? "bg-navy-900 text-white"
                        : "text-slate-700 hover:bg-slate-100"
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
            <NavLink
              to="/guide"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium border-t border-slate-100 mt-1 pt-2.5 ${
                  isActive ? "bg-navy-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`
              }
            >
              <BookOpen className="w-4 h-4" />
              <span>คู่มือการใช้งานระบบ</span>
            </NavLink>
            <NavLink
              to="/field"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold ${
                  isActive ? "bg-hydro-600 text-white" : "text-hydro-700 hover:bg-hydro-50"
                }`
              }
            >
              <Smartphone className="w-4 h-4" />
              <span>เก็บข้อมูลภาคสนาม</span>
            </NavLink>
            <NavLink
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                  isActive ? "bg-navy-900 text-white" : "text-slate-700 hover:bg-slate-100"
                }`
              }
            >
              <ShieldCheck className="w-4 h-4" />
              <span>จัดการข้อมูล</span>
            </NavLink>
          </div>
        </>
      )}
    </header>
  );
}
