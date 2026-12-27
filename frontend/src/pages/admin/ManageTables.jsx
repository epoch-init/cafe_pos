import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, History, ChevronRight, UserCheck, ToggleLeft, ToggleRight, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';
import useVenueStore from '../../store/venueStore';

export default function ManageTables() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { manualTableAssignment, setVenueDetails } = useVenueStore();

  const [tables, setTables] = useState([]);
  const [waitstaffUsers, setWaitstaffUsers] = useState([]);
  const [name, setName] = useState('');
  const [assignedStaffId, setAssignedStaffId] = useState('');
  const [togglingMode, setTogglingMode] = useState(false);

  const canManageTables = ['superadmin', 'admin'].includes(user?.role) || user?.is_superuser;

  useEffect(() => {
    fetchTables();
    fetchStaff();
  }, []);

  const fetchTables = async () => {
    try {
      const res = await api.get('tables/');
      setTables(res.data);
    } catch (e) {
      toast.error('Failed to load tables');
    }
  };

  const fetchStaff = async () => {
    try {
      const res = await api.get('auth/public-users/');
      setWaitstaffUsers(res.data.filter(u => u.role === 'waitstaff'));
    } catch (e) { }
  };

  const handleToggleAssignmentMode = async () => {
    setTogglingMode(true);
    try {
      const nextMode = !manualTableAssignment;
      const res = await api.post('tables/toggle_assignment_mode/', { enabled: nextMode });
      setVenueDetails({ manualTableAssignment: res.data.manual_table_assignment });
      toast.success(
        res.data.manual_table_assignment
          ? 'Manual Table Assignment Mode is ON: Waitstaff can only order on assigned tables.'
          : 'Manual Table Assignment Mode is OFF: Any waitstaff can order on any table.'
      );
    } catch (e) {
      toast.error('Failed to toggle table assignment mode.');
    } finally {
      setTogglingMode(false);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      const payload = {
        name: name.trim(),
        status: 'free',
        assigned_staff: assignedStaffId ? parseInt(assignedStaffId) : null
      };
      await api.post('tables/', payload);
      toast.success('Table added');
      setName('');
      setAssignedStaffId('');
      fetchTables();
    } catch (error) {
      toast.error('Error adding table');
    }
  };

  const handleAssignStaff = async (e, tableId, staffId) => {
    e.stopPropagation();
    try {
      const res = await api.post(`tables/${tableId}/assign_staff/`, {
        staff_id: staffId ? parseInt(staffId) : null
      });
      toast.success(
        res.data.assigned_staff_username
          ? `Table assigned to @${res.data.assigned_staff_username}`
          : 'Table unassigned'
      );
      fetchTables();
    } catch (err) {
      toast.error('Failed to update table assignment');
    }
  };

  const handleDelete = async (e, id, status, tName) => {
    e.stopPropagation();
    if (status !== 'free') return toast.error("Cannot delete an occupied table!");
    if (!window.confirm(`Delete table "${tName}"?`)) return;
    try {
      await api.delete(`tables/${id}/`);
      toast.success('Table deleted');
      fetchTables();
    } catch (error) {
      toast.error('Error deleting table');
    }
  };

  return (
    <div className="max-w-5xl mx-auto h-full flex flex-col space-y-6 pb-8">
      {/* Header & Assignment Mode Switch */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-main">{t('floor_tables')}</h1>
          <p className="text-text-muted text-xs sm:text-sm mt-0.5">
            {t('floor_desc') || 'Configure dining floor layout, assign waitstaff, and inspect history'}
          </p>
        </div>

        {canManageTables && (
          <button
            type="button"
            onClick={handleToggleAssignmentMode}
            disabled={togglingMode}
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border transition-all text-xs font-bold shadow-sm ${manualTableAssignment
                ? 'bg-brand-orange-light text-brand-orange border-brand-orange/40 shadow-brand-orange/10'
                : 'bg-surface text-text-muted border-border-light hover:text-text-main'
              }`}
            title="Toggle between mandatory table assignment and open free-for-all ordering"
          >
            {manualTableAssignment ? (
              <ToggleRight size={22} className="text-brand-orange" />
            ) : (
              <ToggleLeft size={22} className="text-text-muted" />
            )}
            <div className="text-left">
              <span className="block leading-none">
                {manualTableAssignment ? 'Assignment Mode: ON' : 'Assignment Mode: OFF'}
              </span>
              <span className="text-[10px] font-normal opacity-80">
                {manualTableAssignment ? 'Locked to assigned staff' : 'Any waiter can order'}
              </span>
            </div>
          </button>
        )}
      </div>

      {/* Table Creation Form with Optional Waitstaff Assignment */}
      {canManageTables && (
        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-surface p-4 rounded-2xl shadow-sm border border-border-light">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('table_placeholder')}
            className="sm:col-span-6 bg-bg-main border border-border-light rounded-xl px-4 py-3 outline-none focus:border-brand-orange text-sm text-text-main font-bold shadow-inner"
          />

          <select
            value={assignedStaffId}
            onChange={(e) => setAssignedStaffId(e.target.value)}
            className="sm:col-span-4 bg-bg-main border border-border-light rounded-xl px-3 py-3 outline-none focus:border-brand-orange text-xs text-text-main font-semibold cursor-pointer"
          >
            <option value="">{t('unassigned') || '-- Unassigned (Any Waiter) --'}</option>
            {waitstaffUsers.map((w) => (
              <option key={w.id} value={w.id}>
                @{w.username}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="sm:col-span-2 bg-brand-orange text-white px-4 py-3 rounded-xl font-bold hover:bg-brand-orange-hover flex items-center justify-center gap-1.5 text-xs sm:text-sm shadow-md shadow-brand-orange/20 active:scale-95 transition-all"
          >
            <Plus size={18} /> {t('add_table')}
          </button>
        </form>
      )}

      {/* Interactive Table Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {tables.map(table => {
          const isFree = table.status === 'free';
          const assignedUser = waitstaffUsers.find(u => u.id === table.assigned_staff_id);

          return (
            <div
              key={table.id}
              onClick={() => navigate(`/admin/floor/${table.id}`)}
              className="bg-surface rounded-2xl p-4 shadow-sm border border-border-light hover:border-brand-orange flex flex-col items-center justify-between relative cursor-pointer group hover:-translate-y-1 hover:shadow-lg transition-all active:scale-95 min-h-[190px]"
              title="Click to view full order history & audit for this table"
            >
              {canManageTables && isFree && (
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, table.id, table.status, table.name)}
                  className="absolute top-2.5 right-2.5 text-text-muted hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 p-1.5 rounded-lg transition-colors z-10"
                  title="Delete table"
                >
                  <Trash2 size={15} />
                </button>
              )}

              <div className="w-12 h-12 rounded-2xl bg-bg-main border border-border-light flex items-center justify-center font-serif text-2xl font-bold text-text-main group-hover:text-brand-orange group-hover:scale-110 transition-all mb-1 mt-1">
                {table.name}
              </div>

              <div className="flex flex-col items-center gap-1 my-1 w-full text-center">
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md ${isFree ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>
                  {isFree ? t('free').toUpperCase() : `${parseFloat(table.running_total).toFixed(2)} Nfk`}
                </span>

                {/* Inline Waitstaff Assignment Dropdown */}
                {canManageTables ? (
                  <div className="w-full mt-1" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={table.assigned_staff_id || ''}
                      onChange={(e) => handleAssignStaff(e, table.id, e.target.value)}
                      className={`w-full text-[10px] py-1 px-1.5 rounded-lg border outline-none font-bold cursor-pointer transition-colors ${table.assigned_staff_id
                          ? 'bg-brand-orange-light text-brand-orange border-brand-orange/30'
                          : 'bg-bg-main text-text-muted border-border-light hover:border-border-light'
                        }`}
                      title="Assign specific waitstaff to this table"
                    >
                      <option value="">{t('unassigned') || 'Unassigned'}</option>
                      {waitstaffUsers.map((w) => (
                        <option key={w.id} value={w.id}>
                          @{w.username}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  table.assigned_staff_username && (
                    <span className="text-[10px] font-mono text-brand-orange font-bold truncate max-w-[120px]">
                      @{table.assigned_staff_username}
                    </span>
                  )
                )}
              </div>

              <div className="w-full pt-2 mt-2 border-t border-border-light flex items-center justify-between text-[11px] font-bold text-brand-orange">
                <span className="flex items-center gap-1 font-mono text-[10px] text-text-muted group-hover:text-brand-orange transition-colors">
                  <History size={12} /> {t('history') || 'History'}
                </span>
                <ChevronRight size={14} className="opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </div>
          );
        })}
      </div>

      {tables.length === 0 && (
        <div className="p-12 text-center text-text-muted font-mono text-sm bg-surface rounded-3xl border border-dashed border-border-light">
          No dining tables configured yet. Use the form above to add your first table.
        </div>
      )}
    </div>
  );
}