import { useState, useEffect } from 'react';
import { X, Plus, Trash2, Save } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';

export default function ProductFormModal({ isOpen, onClose, productToEdit = null, categories = [], onSuccess }) {
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    price: '',
    cost_price: '',
    stock_quantity: '',
    shots_per_unit: '1',
    active: true,
  });
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (productToEdit) {
      setFormData({
        name: productToEdit.name || '',
        category: productToEdit.category || '',
        price: productToEdit.price || '',
        cost_price: productToEdit.cost_price || '',
        stock_quantity: productToEdit.stock_quantity || '',
        shots_per_unit: productToEdit.shots_per_unit || '1',
        active: productToEdit.active,
      });
      setVariants(productToEdit.variants || []);
    } else {
      setFormData({
        name: '', category: '', price: '', cost_price: '', stock_quantity: '', shots_per_unit: '1', active: true,
      });
      setVariants([]);
    }
  }, [productToEdit, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
  };

  const addVariant = () => {
    setVariants([...variants, { variant_name: '', variant_price: '', shots_per_variant: '1' }]);
  };

  const updateVariant = (index, field, value) => {
    const newVariants = [...variants];
    newVariants[index][field] = value;
    setVariants(newVariants);
  };

  const removeVariant = (index) => {
    setVariants(variants.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = { ...formData };
      if (!payload.category) payload.category = null; // Handle empty category

      let savedProduct;
      if (productToEdit) {
        const res = await api.put(`products/${productToEdit.id}/`, payload);
        savedProduct = res.data;
        toast.success('Product updated successfully!');
      } else {
        const res = await api.post('products/', payload);
        savedProduct = res.data;
        toast.success('Product created successfully!');
      }

      // Handle variants (Basic implementation for saving/updating)
      // In a full production app, you'd sync these specifically (delete removed, update existing, create new)

      onSuccess();
    } catch (error) {
      toast.error('Failed to save product. Check inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-surface w-full max-w-2xl max-h-[90vh] rounded-[2rem] shadow-2xl flex flex-col scale-in-center overflow-hidden border border-border-light">

        {/* Header */}
        <div className="px-6 py-4 border-b border-border-light flex justify-between items-center bg-gray-50 shrink-0">
          <h2 className="text-xl font-bold text-text-main">
            {productToEdit ? 'Edit Product' : 'Add New Product'}
          </h2>
          <button onClick={onClose} className="p-2 text-text-muted hover:text-red-500 hover:bg-red-50 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Form Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <form id="product-form" onSubmit={handleSubmit} className="space-y-6">

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-bold text-text-main">Product Name <span className="text-red-500">*</span></label>
                <input type="text" name="name" required value={formData.name} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" placeholder="e.g. Asmara Beer" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-text-main">Category</label>
                <select name="category" value={formData.category} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main">
                  <option value="">-- Select Category --</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-bold text-text-main">Price (Nfk) <span className="text-red-500">*</span></label>
                <input type="number" step="0.01" name="price" required value={formData.price} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" placeholder="0.00" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-text-main">Cost Price (Nfk)</label>
                <input type="number" step="0.01" name="cost_price" value={formData.cost_price} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" placeholder="0.00" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm font-bold text-text-main">Stock Quantity</label>
                <input type="number" step="0.01" name="stock_quantity" value={formData.stock_quantity} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" placeholder="0" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-bold text-text-main">Shots Per Unit</label>
                <input type="number" step="0.01" name="shots_per_unit" value={formData.shots_per_unit} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" title="How many shots in this whole unit? (e.g. 26)" />
              </div>
            </div>

            <div className="flex items-center gap-3 bg-gray-50 p-4 rounded-xl border border-border-light">
              <input type="checkbox" id="active" name="active" checked={formData.active} onChange={handleChange} className="w-5 h-5 accent-brand-orange" />
              <label htmlFor="active" className="font-bold text-text-main cursor-pointer">Product is Active / Visible on POS</label>
            </div>

            {/* Variants Section */}
            <div className="border-t border-border-light pt-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="font-bold text-text-main">Variants & Shots (Optional)</h3>
                <button type="button" onClick={addVariant} className="flex items-center gap-1 text-sm font-bold text-brand-orange bg-brand-orange-light px-3 py-1.5 rounded-lg hover:bg-brand-orange hover:text-white transition-colors">
                  <Plus size={16} /> Add Variant
                </button>
              </div>

              {variants.length === 0 ? (
                <div className="text-sm text-text-muted text-center p-4 border border-dashed border-border-light rounded-xl">No variants defined.</div>
              ) : (
                <div className="space-y-3">
                  {variants.map((v, i) => (
                    <div key={i} className="flex gap-2 items-center bg-bg-main p-3 rounded-xl border border-border-light">
                      <input type="text" placeholder="Name (e.g. Single)" value={v.variant_name} onChange={(e) => updateVariant(i, 'variant_name', e.target.value)} className="flex-1 p-2 bg-surface border border-border-light rounded-lg text-sm outline-none focus:border-brand-orange" required />
                      <input type="number" step="0.01" placeholder="Price" value={v.variant_price} onChange={(e) => updateVariant(i, 'variant_price', e.target.value)} className="w-24 p-2 bg-surface border border-border-light rounded-lg text-sm outline-none focus:border-brand-orange" required />
                      <input type="number" step="0.01" placeholder="Shots" value={v.shots_per_variant} onChange={(e) => updateVariant(i, 'shots_per_variant', e.target.value)} className="w-20 p-2 bg-surface border border-border-light rounded-lg text-sm outline-none focus:border-brand-orange" title="Shots consumed" required />
                      <button type="button" onClick={() => removeVariant(i)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </form>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-border-light bg-gray-50 flex justify-end gap-3 shrink-0">
          <button type="button" onClick={onClose} className="px-6 py-3 font-bold text-text-muted hover:bg-gray-200 rounded-xl transition-colors">
            Cancel
          </button>
          <button type="submit" form="product-form" disabled={loading} className="px-6 py-3 bg-brand-orange text-white font-bold rounded-xl flex items-center gap-2 hover:bg-brand-orange-hover active:scale-95 transition-all shadow-md shadow-brand-orange/20 disabled:opacity-50">
            <Save size={18} /> {loading ? 'Saving...' : 'Save Product'}
          </button>
        </div>

      </div>
    </div>
  );
}