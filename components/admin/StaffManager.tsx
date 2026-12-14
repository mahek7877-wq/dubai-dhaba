"use client";

import { useState } from "react";
import { CheckCircle2, Circle, ClipboardList, ExternalLink, KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { createTask, deleteStaff, deleteTask, saveStaff, setRolePermissions, setTaskStatus } from "@/lib/actions";
import { TABLES } from "@/lib/config";
import { PERMISSIONS, ROLE_LABEL } from "@/lib/inventory-data";
import type { AppState, Permission, StaffMember, StaffRole, StaffTask } from "@/lib/types";
import { cn, formatTime } from "@/lib/utils";

export function StaffManager({ state }: { state: AppState }) {
  const [edit, setEdit] = useState<StaffMember | "new" | null>(null);

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <Users className="h-6 w-6 text-gold-500" />
        <div className="flex-1">
          <h2 className="font-display text-lg font-bold text-emerald-900">Staff, roles & tasks</h2>
          <p className="text-xs text-charcoal-600">
            Staff log in on their own phone at <b>/staff</b> with their name and PIN, and see only what their role allows.
          </p>
        </div>
        <Link href="/staff" target="_blank" className="btn-ghost">
          Open staff login <ExternalLink className="h-4 w-4" />
        </Link>
        <button className="btn-primary" onClick={() => setEdit("new")}>
          <UserPlus className="h-4 w-4" /> Add staff
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4">
          <h3 className="mb-3 font-bold text-emerald-900">Team ({state.staff.length})</h3>
          {state.staff.length === 0 ? (
            <p className="py-6 text-center text-sm text-charcoal-400">No staff yet. Add your manager and waiters.</p>
          ) : (
            <ul className="divide-y divide-charcoal-100">
              {state.staff.map((m) => {
                const open = state.tasks.filter((t) => t.status !== "done" && (t.assigneeId === m.id || t.assigneeId === `role:${m.role}`)).length;
                return (
                  <li key={m.id} className="flex items-center gap-3 py-2.5">
                    <span className={cn("flex h-10 w-10 items-center justify-center rounded-full font-bold", m.role === "manager" ? "bg-emerald-800 text-gold-300" : "bg-gold-100 text-gold-700")}>
                      {m.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-semibold", !m.active && "text-charcoal-400 line-through")}>{m.name}</p>
                      <p className="text-xs text-charcoal-600">
                        {ROLE_LABEL[m.role]}
                        {m.role === "waiter" ? ` · ${m.tables.length ? m.tables.join(", ") : "All tables"}` : ""}
                        {m.lastLoginAt ? ` · last login ${new Date(m.lastLoginAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : " · never logged in"}
                      </p>
                    </div>
                    {open > 0 && <span className="chip bg-gold-100 text-gold-700">{open} task{open > 1 ? "s" : ""}</span>}
                    <button className="rounded-lg p-2 text-charcoal-600 hover:bg-charcoal-100" onClick={() => setEdit(m)} aria-label={`Edit ${m.name}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <PermissionMatrix state={state} />
      </div>

      <TaskBoard state={state} canCreate by="Owner" />

      {edit && <StaffModal member={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function PermissionMatrix({ state }: { state: AppState }) {
  const toast = useToast();
  const toggle = async (role: StaffRole, p: Permission) => {
    const cur = state.rolePermissions[role];
    const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p];
    await setRolePermissions(role, next);
    toast("success", `${ROLE_LABEL[role]} permissions updated`);
  };
  return (
    <section className="card p-4">
      <h3 className="mb-1 flex items-center gap-2 font-bold text-emerald-900">
        <ShieldCheck className="h-5 w-5 text-gold-500" /> What each role can do
      </h3>
      <p className="mb-3 text-xs text-charcoal-600">Tick to allow. Changes apply on staff phones within seconds.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-charcoal-100 text-left text-xs uppercase tracking-wide text-charcoal-400">
              <th className="py-2">Work</th>
              <th className="w-20 text-center">Manager</th>
              <th className="w-20 text-center">Waiter</th>
            </tr>
          </thead>
          <tbody>
            {PERMISSIONS.map((p) => (
              <tr key={p.id} className="border-b border-charcoal-50">
                <td className="py-2">
                  <p className="font-medium">{p.label}</p>
                  <p className="text-[11px] text-charcoal-400">{p.hint}</p>
                </td>
                {(["manager", "waiter"] as StaffRole[]).map((r) => (
                  <td key={r} className="text-center">
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-emerald-800"
                      checked={state.rolePermissions[r].includes(p.id)}
                      onChange={() => toggle(r, p.id)}
                      aria-label={`${ROLE_LABEL[r]}: ${p.label}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function StaffModal({ member, onClose }: { member: StaffMember | null; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(member?.name ?? "");
  const [role, setRole] = useState<StaffRole>(member?.role ?? "waiter");
  const [phone, setPhone] = useState(member?.phone ?? "");
  const [pin, setPin] = useState("");
  const [tables, setTables] = useState<string[]>(member?.tables ?? []);
  const [active, setActive] = useState(member?.active ?? true);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      await saveStaff(member?.id ?? null, { name, role, phone, pin, tables: role === "waiter" ? tables : [], active });
      toast("success", member ? "Staff updated" : "Staff added", member ? name : `${name} can now log in at /staff with their PIN`);
      onClose();
    } catch (e) {
      toast("error", "Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!member || !window.confirm(`Remove ${member.name}? Their open tasks will be deleted.`)) return;
    await deleteStaff(member.id);
    toast("success", "Staff removed");
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      sheet={false}
      title={member ? `Edit: ${member.name}` : "Add staff member"}
      footer={
        <div className="flex gap-2">
          {member && (
            <button className="btn-danger" onClick={remove}>
              <Trash2 className="h-4 w-4" /> Remove
            </button>
          )}
          <button className="btn-ghost ml-auto" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save} disabled={busy}>
            Save
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="label">Name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Imran" />
        </div>
        <div>
          <label className="label">Role</label>
          <div className="grid grid-cols-2 gap-2">
            {(["manager", "waiter"] as StaffRole[]).map((r) => (
              <button key={r} onClick={() => setRole(r)} className={cn("rounded-xl py-2.5 text-sm font-bold ring-1", role === r ? "bg-emerald-800 text-white ring-emerald-800" : "bg-white ring-charcoal-200")}>
                {ROLE_LABEL[r]}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Mobile (optional)</label>
            <input className="input" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div>
            <label className="label flex items-center gap-1">
              <KeyRound className="h-3 w-3" /> {member ? "New PIN (blank = keep)" : "Login PIN (4–6 digits)"}
            </label>
            <input className="input font-mono tracking-widest" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </div>
        </div>
        {role === "waiter" && (
          <div>
            <label className="label">Section — tables this waiter handles (none ticked = all tables)</label>
            <div className="flex flex-wrap gap-1.5">
              {TABLES.map((t) => {
                const on = tables.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => setTables((xs) => (on ? xs.filter((x) => x !== t.id) : [...xs, t.id]))}
                    className={cn("w-11 rounded-lg py-1.5 text-xs font-bold ring-1", on ? "bg-gold-400 text-emerald-950 ring-gold-500" : "bg-white ring-charcoal-200")}
                  >
                    {t.id}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-emerald-800" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active (can log in)
        </label>
      </div>
    </Modal>
  );
}

// ================================================================== Tasks

const PRIORITY: Record<StaffTask["priority"], string> = {
  high: "bg-red-100 text-red-700",
  normal: "bg-charcoal-100 text-charcoal-700",
  low: "bg-sky-50 text-sky-700",
};

export function assigneeLabel(state: AppState, id: string): string {
  if (id === "role:manager") return "All managers";
  if (id === "role:waiter") return "All waiters";
  return state.staff.find((s) => s.id === id)?.name ?? "(removed)";
}

/** Task list. With `forStaff`, shows only that person's tasks (and tasks for their whole role). */
export function TaskBoard({ state, canCreate, by, forStaff }: { state: AppState; canCreate: boolean; by: string; forStaff?: StaffMember }) {
  const toast = useToast();
  const [show, setShow] = useState<"open" | "done">("open");
  const [form, setForm] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [assignee, setAssignee] = useState("role:waiter");
  const [priority, setPriority] = useState<StaffTask["priority"]>("normal");
  const [due, setDue] = useState("");

  const assignable = forStaff ? state.staff.filter((s) => s.active && (forStaff.role === "manager" ? s.role === "waiter" : false)) : state.staff.filter((s) => s.active);

  const mine = (t: StaffTask) => !forStaff || t.assigneeId === forStaff.id || t.assigneeId === `role:${forStaff.role}` || t.createdBy === forStaff.name;
  const list = state.tasks
    .filter((t) => mine(t) && (show === "open" ? t.status !== "done" : t.status === "done"))
    .sort((a, b) => (show === "open" ? (b.priority === "high" ? 1 : 0) - (a.priority === "high" ? 1 : 0) || (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity) : (b.doneAt ?? 0) - (a.doneAt ?? 0)))
    .slice(0, 100);

  const add = async () => {
    try {
      await createTask({ title, notes, assigneeId: assignee, priority, dueAt: due ? new Date(due).getTime() : undefined, createdBy: by });
      toast("success", "Task assigned", assigneeLabel(state, assignee));
      setTitle("");
      setNotes("");
      setDue("");
      setForm(false);
    } catch (e) {
      toast("error", "Couldn't create task", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <section className="card p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-2 font-bold text-emerald-900">
          <ClipboardList className="h-5 w-5 text-gold-500" /> {forStaff ? "My tasks" : "Tasks"}
        </h3>
        <div className="ml-auto flex overflow-hidden rounded-xl ring-1 ring-charcoal-200">
          {(["open", "done"] as const).map((s) => (
            <button key={s} onClick={() => setShow(s)} className={cn("px-3 py-2 text-xs font-bold", show === s ? "bg-emerald-800 text-white" : "bg-white")}>
              {s === "open" ? "To do" : "Done"}
            </button>
          ))}
        </div>
        {canCreate && (
          <button className="btn-primary py-2" onClick={() => setForm((f) => !f)}>
            <Plus className="h-4 w-4" /> Assign task
          </button>
        )}
      </div>

      {form && canCreate && (
        <div className="mb-4 grid gap-2 rounded-2xl bg-charcoal-50 p-3 sm:grid-cols-2">
          <input className="input sm:col-span-2" placeholder="Task, e.g. Clean Majlis area before 7 pm" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="input min-h-[50px] sm:col-span-2" placeholder="Details (optional)" value={notes} maxLength={400} onChange={(e) => setNotes(e.target.value)} />
          <select className="input" value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            {!forStaff && <option value="role:manager">All managers</option>}
            <option value="role:waiter">All waiters</option>
            {assignable.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({ROLE_LABEL[s.role]})
              </option>
            ))}
          </select>
          <select className="input" value={priority} onChange={(e) => setPriority(e.target.value as StaffTask["priority"])}>
            <option value="high">High priority</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
          <div className="sm:col-span-2">
            <label className="label">Due (optional)</label>
            <input className="input" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
          <button className="btn-gold sm:col-span-2" onClick={add}>
            Assign
          </button>
        </div>
      )}

      {list.length === 0 ? (
        <p className="py-6 text-center text-sm text-charcoal-400">{show === "open" ? "No pending tasks 🎉" : "No completed tasks yet."}</p>
      ) : (
        <ul className="space-y-2">
          {list.map((t) => {
            const overdue = t.status !== "done" && t.dueAt && t.dueAt < Date.now();
            return (
              <li key={t.id} className={cn("flex items-start gap-3 rounded-xl p-3 ring-1", overdue ? "bg-red-50 ring-red-200" : "bg-white ring-charcoal-100")}>
                <button
                  className="mt-0.5"
                  onClick={() => setTaskStatus(t.id, t.status === "done" ? "todo" : "done", forStaff?.name ?? by)}
                  aria-label={t.status === "done" ? "Mark not done" : "Mark done"}
                >
                  {t.status === "done" ? <CheckCircle2 className="h-6 w-6 text-emerald-700" /> : <Circle className="h-6 w-6 text-charcoal-200" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-semibold", t.status === "done" && "text-charcoal-400 line-through")}>{t.title}</p>
                  {t.notes && <p className="text-xs text-charcoal-600">{t.notes}</p>}
                  <div className="mt-1 flex flex-wrap gap-1.5 text-[11px]">
                    <span className={cn("chip", PRIORITY[t.priority])}>{t.priority}</span>
                    <span className="chip bg-emerald-50 text-emerald-800">→ {assigneeLabel(state, t.assigneeId)}</span>
                    {t.dueAt && (
                      <span className={cn("chip", overdue ? "bg-red-600 text-white" : "bg-charcoal-100 text-charcoal-700")}>
                        Due {new Date(t.dueAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} {formatTime(t.dueAt)}
                      </span>
                    )}
                    <span className="text-charcoal-400">by {t.createdBy}</span>
                    {t.doneBy && <span className="text-emerald-700">✓ {t.doneBy}</span>}
                  </div>
                </div>
                {(!forStaff || t.createdBy === forStaff.name) && (
                  <button className="rounded-lg p-1.5 text-charcoal-400 hover:bg-charcoal-100 hover:text-red-600" onClick={() => deleteTask(t.id)} aria-label="Delete task">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
