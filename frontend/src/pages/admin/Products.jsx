import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit2, Trash2, Search, Image as ImageIcon, BarChart2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../lib/axios';
import useAuthStore from '../../store/authStore';
import ProductFormModal from '../../components/ProductFormModal';
import ActivationModal from '../../components/ActivationModal';

export default function Products() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [drmStatus, setDrmStatus] = useState(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [productToEdit, setProductToEdit] = useState(null);
  const [isActivationModalOpen, setIsActivationModalOpen] = useState(false);

  // Super-Admins, Admins, and Cashiers have full CRUD rights over products
  const canManageProducts = ['superadmin', 'admin', 'cashier'].includes(user?.role) || user?.is_superuser;

  useEffect(() => {
    fetchData();
    fetchDrm();
  }, []);

  const fetchData = async () => {
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('products/'),
        api.get('categories/')
      ]);
      setProducts(prodRes.data);
      setCategories(catRes.data);
    } catch (error) {
      toast.error('Failed to load products');
    }
  };

  const fetchDrm = async () => {
    try {
      const res = await api.get('drm/status/');
      setDrmStatus(res.data);
    } catch (e) { }
  };

  const handleOpenAdd = () => {
    if (drmStatus && !drmStatus.is_activated && products.length >= drmStatus.max_products) {
      setIsActivationModalOpen(true);
      return;
    }
    setProductToEdit(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (e, product) => {
    e.stopPropagation();
    setProductToEdit(product);
    setIsModalOpen(true);
  };

  const handleDelete = async (e, id, name) => {
    e.stopPropagation();
    if (window.confirm(`Are you sure you want to delete ${name}?`)) {
      try {
        await api.delete(`products/${id}/`);
        toast.success('Product deleted.');
        fetchData();
        fetchDrm();
      } catch (error) {
        toast.error('Failed to delete product.');
      }
    }
  };

  const filteredProducts = products.filter(p => {
    const searchLower = search.toLowerCase();
    const matchEn = p.name.toLowerCase().includes(searchLower);
    const matchTi = p.name_ti ? p.name_ti.toLowerCase().includes(searchLower) : false;
    return matchEn || matchTi;
  });

  return (
    <div className="max-w-7xl mx-auto flex flex-col h-full">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 shrink-0">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-text-main">Products</h1>
            {drmStatus && (
              <span
                onClick={() => !drmStatus.is_activated && setIsActivationModalOpen(true)}
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase cursor-pointer border ${drmStatus.is_activated
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 border-emerald-500/30'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 border-amber-500/40 animate-pulse'
                  }`}
                title={drmStatus.is_activated ? 'Machine Licensed' : 'Click to activate full license'}
              >
                {drmStatus.is_activated ? '✓ Licensed' : `Trial (${products.length}/${drmStatus.max_products})`}
              </span>
            )}
          </div>
          <p className="text-text-muted text-sm mt-0.5">
            {canManageProducts
              ? 'Click any product to inspect sales details & portions (Full CRUD Enabled)'
              : 'POS menu catalog (Read-only for Manager)'}
          </p>
        </div>

        <div className="flex w-full md:w-auto gap-3">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
            <input
              type="text"
              placeholder="Search (EN / ትግርኛ)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-surface border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm shadow-sm"
            />
          </div>
          {canManageProducts && (
            <button
              onClick={handleOpenAdd}
              className="flex items-center gap-2 bg-brand-orange text-white px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-brand-orange-hover active:scale-95 transition-all shadow-md shrink-0"
            >
              <Plus size={18} /> <span className="hidden sm:inline">Add Product</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-surface border border-border-light rounded-2xl shadow-sm overflow-hidden flex-1 flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[650px]">
            <thead>
              <tr className="bg-bg-main border-b border-border-light text-text-muted text-sm uppercase tracking-wider">
                <th className="p-4 font-semibold">Image</th>
                <th className="p-4 font-semibold">Name (Click for Sales Report)</th>
                <th className="p-4 font-semibold">Category</th>
                <th className="p-4 font-semibold">Price (Nfk)</th>
                <th className="p-4 font-semibold">Status</th>
                {canManageProducts && <th className="p-4 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-light">
              {filteredProducts.map((product) => (
                <tr
                  key={product.id}
                  onClick={() => navigate(`/admin/products/${product.id}`)}
                  className="hover:bg-gray-50 dark:hover:bg-stone-800/40 transition-colors cursor-pointer group"
                >
                  <td className="p-4">
                    <div className="w-12 h-12 rounded-lg bg-gray-100 border border-border-light flex items-center justify-center overflow-hidden">
                      {product.image ? (
                        <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                      ) : (
                        <ImageIcon size={20} className="text-text-muted" />
                      )}
                    </div>
                  </td>
                  <td className="p-4">
                    <div className="font-bold text-text-main group-hover:text-brand-orange flex items-center gap-1.5 transition-colors">
                      {product.name}
                      <BarChart2 size={14} className="opacity-0 group-hover:opacity-100 text-brand-orange transition-opacity" />
                    </div>
                    {product.name_ti && (
                      <div className="text-xs text-text-muted font-sans font-medium">{product.name_ti}</div>
                    )}
                  </td>
                  <td className="p-4 text-text-muted">{product.category_name || '—'}</td>
                  <td className="p-4 font-bold text-brand-orange">
                    {product.variants?.length > 0 ? (
                      <div className="inline-flex flex-col">
                        <span className="text-green-600 text-xs bg-green-100 dark:bg-green-950/70 px-2 py-0.5 rounded-md font-semibold">
                          {product.variants.length} Portions
                        </span>
                        <span className="text-[11px] text-text-muted mt-0.5">
                          From ${parseFloat(product.variants[0].variant_price).toFixed(2)}
                        </span>
                      </div>
                    ) : (
                      parseFloat(product.price).toFixed(2)
                    )}
                  </td>
                  <td className="p-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${product.active ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'}`}>
                      {product.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManageProducts && (
                    <td className="p-4">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={(e) => handleOpenEdit(e, product)}
                          className="p-2 text-text-muted hover:text-brand-orange hover:bg-brand-orange-light rounded-lg transition-colors"
                          title="Edit Product"
                        >
                          <Edit2 size={18} />
                        </button>
                        <button
                          onClick={(e) => handleDelete(e, product.id, product.name)}
                          className="p-2 text-text-muted hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete Product"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {filteredProducts.length === 0 && (
                <tr><td colSpan={canManageProducts ? "6" : "5"} className="p-8 text-center text-text-muted">No products found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {canManageProducts && (
        <ProductFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          productToEdit={productToEdit}
          categories={categories}
          onSuccess={() => {
            setIsModalOpen(false);
            fetchData();
            fetchDrm();
          }}
          onLimitReached={() => setIsActivationModalOpen(true)}
        />
      )}

      <ActivationModal
        isOpen={isActivationModalOpen}
        onClose={() => setIsActivationModalOpen(false)}
        onSuccess={() => {
          fetchDrm();
          fetchData();
        }}
        triggerReason="Trial limit reached (Maximum 5 products). Scan QR code with the Mobile Activator to activate this machine."
      />
    </div>
  );
}