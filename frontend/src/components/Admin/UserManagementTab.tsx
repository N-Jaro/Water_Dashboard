import { useEffect, useState } from "react";
import { UserPlus, Shield, Smartphone, Power, KeyRound, X } from "lucide-react";
import {
  adminCreateUser,
  adminUpdateUser,
  fetchAdminUsers,
  fetchTambonsList,
  type ManagedUserItem,
  type TambonListItem,
} from "../../services/apiService";

export default function UserManagementTab({
  onNotify,
}: {
  onNotify: (type: "ok" | "err", text: string) => void;
}) {
  const [users, setUsers] = useState<ManagedUserItem[]>([]);
  const [tambons, setTambons] = useState<TambonListItem[]>([]);
  const [creating, setCreating] = useState(false);
  const [resetTarget, setResetTarget] = useState<ManagedUserItem | null>(null);
  const [newPassword, setNewPassword] = useState("");

  const [form, setForm] = useState({
    username: "",
    displayName: "",
    password: "",
    role: "OFFICER" as "ADMIN" | "OFFICER",
    subdistrictId: "",
  });

  const load = () => {
    fetchAdminUsers()
      .then((res) => setUsers(res.items))
      .catch((err) => onNotify("err", err instanceof Error ? err.message : "โหลดรายชื่อผู้ใช้ไม่สำเร็จ"));
  };

  useEffect(() => {
    load();
    fetchTambonsList({}).then((res) => setTambons(res.items)).catch(console.error);
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminCreateUser({
        username: form.username.trim(),
        displayName: form.displayName.trim(),
        password: form.password,
        role: form.role,
        subdistrictId: form.role === "OFFICER" && form.subdistrictId ? Number(form.subdistrictId) : null,
      });
      onNotify("ok", `สร้างบัญชี "${form.username}" เรียบร้อยแล้ว`);
      setCreating(false);
      setForm({ username: "", displayName: "", password: "", role: "OFFICER", subdistrictId: "" });
      load();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "สร้างบัญชีไม่สำเร็จ");
    }
  };

  const toggleActive = async (u: ManagedUserItem) => {
    try {
      await adminUpdateUser(u.id, { isActive: !u.isActive });
      onNotify("ok", u.isActive ? `ปิดการใช้งาน ${u.username} แล้ว` : `เปิดใช้งาน ${u.username} แล้ว`);
      load();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "อัปเดตไม่สำเร็จ");
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPassword.length < 4) return;
    try {
      await adminUpdateUser(resetTarget.id, { password: newPassword });
      onNotify("ok", `รีเซ็ตรหัสผ่านของ ${resetTarget.username} เรียบร้อยแล้ว`);
      setResetTarget(null);
      setNewPassword("");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "รีเซ็ตรหัสผ่านไม่สำเร็จ");
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-card overflow-hidden">
      <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-navy-900">
            จัดการบัญชีผู้ใช้งานและสิทธิ์ประจำตำบล (RBAC)
          </h2>
          <p className="text-xs text-slate-500">
            เจ้าหน้าที่เก็บข้อมูล (OFFICER) จะเข้าถึงและส่งข้อมูลได้เฉพาะตำบลที่กำหนดเท่านั้น
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-navy-900 hover:bg-hydro-700 text-white text-xs font-semibold"
        >
          <UserPlus className="w-4 h-4" />
          <span>สร้างบัญชีเจ้าหน้าที่ใหม่</span>
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-slate-600 font-semibold">
            <tr>
              <th className="px-4 py-2.5 text-left">ชื่อ-สกุล / ชื่อผู้ใช้</th>
              <th className="px-4 py-2.5 text-left">บทบาท (Role)</th>
              <th className="px-4 py-2.5 text-left">ตำบลรับผิดชอบ</th>
              <th className="px-4 py-2.5 text-center">จำนวนที่ส่ง</th>
              <th className="px-4 py-2.5 text-center">สถานะ</th>
              <th className="px-4 py-2.5 text-center">จัดการ</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-bold text-slate-900">{u.displayName}</div>
                  <div className="text-slate-400">@{u.username}</div>
                </td>
                <td className="px-4 py-3">
                  {u.role === "ADMIN" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-navy-900 text-white font-semibold">
                      <Shield className="w-3 h-3" />
                      ผู้ดูแลระบบ (ADMIN)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-hydro-50 text-hydro-700 border border-hydro-200 font-semibold">
                      <Smartphone className="w-3 h-3" />
                      เจ้าหน้าที่ตำบล (OFFICER)
                    </span>
                  )}
                </td>
                <td className="px-4 py-3 text-slate-700">
                  {u.role === "ADMIN"
                    ? "ทุกตำบล (ทั้งหมด)"
                    : u.subdistrict
                      ? `ต.${u.subdistrict} อ.${u.district} จ.${u.province}`
                      : "ยังไม่กำหนด"}
                </td>
                <td className="px-4 py-3 text-center font-semibold tabular-nums">
                  {u.submissionCount}
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      u.isActive
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {u.isActive ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <div className="inline-flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setResetTarget(u);
                        setNewPassword("");
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100"
                      title="รีเซ็ตรหัสผ่าน"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(u)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-amber-50 hover:text-amber-700"
                      title={u.isActive ? "ปิดการใช้งาน" : "เปิดใช้งาน"}
                    >
                      <Power className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create User Modal */}
      {creating && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">สร้างบัญชีผู้ใช้งานใหม่</h3>
              <button type="button" onClick={() => setCreating(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ชื่อผู้ใช้ (Username) *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="เช่น officer_bankham"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">ชื่อ-นามสกุลที่แสดง *</label>
                <input
                  type="text"
                  required
                  value={form.displayName}
                  onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                  placeholder="เช่น นายสมชาย ใจดี (อบต.บ้านขาม)"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">รหัสผ่าน / PIN (อย่างน้อย 4 ตัว) *</label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="กำหนดรหัสผ่านให้เจ้าหน้าที่"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">บทบาท (Role)</label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value as "ADMIN" | "OFFICER" })}
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="OFFICER">เจ้าหน้าที่เก็บข้อมูลประจำตำบล (OFFICER)</option>
                  <option value="ADMIN">ผู้ดูแลระบบส่วนกลาง (ADMIN)</option>
                </select>
              </div>
              {form.role === "OFFICER" && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">ตำบลที่รับผิดชอบ *</label>
                  <select
                    required
                    value={form.subdistrictId}
                    onChange={(e) => setForm({ ...form, subdistrictId: e.target.value })}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="">-- เลือกตำบล --</option>
                    {tambons.map((t) => (
                      <option key={t.id} value={t.id}>
                        จ.{t.province} / อ.{t.district} / ต.{t.subdistrict}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button type="button" onClick={() => setCreating(false)} className="h-9 px-4 rounded-lg border border-slate-200">
                  ยกเลิก
                </button>
                <button type="submit" className="h-9 px-5 rounded-lg bg-navy-900 text-white font-semibold">
                  สร้างบัญชี
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-sm p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-navy-900">
                รีเซ็ตรหัสผ่าน: {resetTarget.username}
              </h3>
              <button type="button" onClick={() => setResetTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <input
                type="text"
                required
                minLength={4}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="รหัสผ่านใหม่ (อย่างน้อย 4 ตัว)"
                className="w-full h-9 px-3 rounded-lg border border-slate-300"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetTarget(null)} className="h-8 px-3 rounded-lg border border-slate-200">
                  ยกเลิก
                </button>
                <button type="submit" className="h-8 px-4 rounded-lg bg-navy-900 text-white font-semibold">
                  บันทึกรหัสผ่านใหม่
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
