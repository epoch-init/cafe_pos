import { useState, useEffect } from 'react';
import { X, Plus, Trash2, Save, Image as ImageIcon, Layers } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';

export default function ProductFormModal({ isOpen, onClose, productToEdit = null, categories = [], onSuccess }) {
  const [formData, setFormData] = useState({
    name: '',
    category: '',
    kitchen: '',
    price: '',
    cost_price: '',
    stock_quantity: '',
    shots_per_unit: '1',
    active: true,
    image: null
  });
  const [kitchens, setKitchens] = useState([]);
  const [variants, setVariants] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('kitchens/').then(res => setKitchens(res.data)).catch(() => { });
  }, []);

  useEffect(() => {
    if (productToEdit) {
      setFormData({
        name: productToEdit.name || '',
        category: productToEdit.category || '',
        kitchen: productToEdit.kitchen || '',
        price: productToEdit.price || '',
        cost_price: productToEdit.cost_price || '',
        stock_quantity: productToEdit.stock_quantity || '',
        shots_per_unit: productToEdit.shots_per_unit || '1',
        active: productToEdit.active !== undefined ? productToEdit.active : true,
        image: null,
      });
      setVariants(productToEdit.variants ? productToEdit.variants.map(v => ({ ...v })) : []);
    } else {
      setFormData({
        name: '',
        category: '',
        kitchen: '',
        price: '',
        cost_price: '',
        stock_quantity: '',
        shots_per_unit: '1',
        active: true,
        image: null
      });
      setVariants([]);
    }
  }, [productToEdit, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked, files } = e.target;
    if (type === 'file') {
      setFormData(prev => ({ ...prev, [name]: files[0] }));
    } else {
      setFormData(prev => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    }
  };

  const addVariant = () => {
    setVariants([...variants, { variant_name: '', variant_price: '', shots_per_variant: '1.00' }]);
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
      const payload = new FormData();
      payload.append('name', formData.name.trim());
      payload.append('price', formData.price || 0);
      payload.append('cost_price', formData.cost_price || 0);
      payload.append('stock_quantity', formData.stock_quantity || 0);
      payload.append('shots_per_unit', formData.shots_per_unit || 1);
      payload.append('active', formData.active ? 'True' : 'False');
      if (formData.category) payload.append('category', formData.category);
      if (formData.kitchen) payload.append('kitchen', formData.kitchen);
      if (formData.image instanceof File) payload.append('image', formData.image);

      // Clean and validate variants
      const cleanVariants = variants
        .filter(v => v.variant_name && v.variant_name.trim() !== '' && v.variant_price !== '')
        .map(v => ({
          ...(v.id ? { id: v.id } : {}),
          variant_name: v.variant_name.trim(),
          variant_price: parseFloat(v.variant_price),
          shots_per_variant: parseFloat(v.shots_per_variant || 1.0)
        }));

      payload.append('variants', JSON.stringify(cleanVariants));

      if (productToEdit) {
        await api.patch(`products/${productToEdit.id}/`, payload, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success('Product and portions updated successfully!');
      } else {
        await api.post('products/', payload, {
          headers: { 'Content-Type': 'multipart/form-data' }
        });
        toast.success('Product and portions created successfully!');
      }
      onSuccess();
    } catch (error) {
      toast.error(error.response?.data?.error || 'Failed to save product. Please check inputs.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-text-main/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      <div className="bg-surface w-full max-w-2xl max-h-[92vh] rounded-[2rem] shadow-2xl flex flex-col scale-in-center overflow-hidden border border-border-light">

        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-border-light flex justify-between items-center bg-gray-50/80 dark:bg-stone-800/60 shrink-0">
          <div>
            <h2 className="text-xl font-bold text-text-main">{productToEdit ? 'Edit Product & Portions' : 'Add New Product'}</h2>
            <p className="text-xs text-text-muted mt-0.5">Configure menu catalog items and serving variants</p>
          </div>
          <button onClick={onClose} className="p-2 text-text-muted hover:text-red-500 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <form id="product-form" onSubmit={handleSubmit} className="space-y-6">

            {/* Image Upload */}
            <div className="flex items-center gap-4 p-4 border border-dashed border-border-light rounded-2xl bg-bg-main">
              <div className="w-16 h-16 rounded-xl bg-gray-200 dark:bg-stone-700 flex items-center justify-center overflow-hidden shrink-0 border border-border-light">
                {formData.image ? (
                  <img src={URL.createObjectURL(formData.image)} className="w-full h-full object-cover" />
                ) : productToEdit?.image ? (
                  <img src={productToEdit.image} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon size={24} className="text-text-muted" />
                )}
              </div>
              <div className="flex-1">
                <label className="text-xs font-bold text-text-main uppercase tracking-wider block mb-1">Product Photo</label>
                <input type="file" name="image" accept="image/*" onChange={handleChange} className="text-xs text-text-muted cursor-pointer" />
              </div>
            </div>

            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Product Name *</label>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="e.g. Asmara Draft Beer"
                  value={formData.name}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Category</label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm text-text-main"
                >
                  <option value="">-- No Category --</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Prep Station</label>
                <select
                  name="kitchen"
                  value={formData.kitchen}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm text-text-main"
                >
                  <option value="">-- General Station --</option>
                  {kitchens.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              </div>
            </div>

            {/* Pricing & Stock */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Base Price (Nfk) *</label>
                <input
                  type="number"
                  step="0.01"
                  name="price"
                  required
                  placeholder="0.00"
                  value={formData.price}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm font-bold text-brand-orange"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Cost Price (Nfk)</label>
                <input
                  type="number"
                  step="0.01"
                  name="cost_price"
                  placeholder="0.00"
                  value={formData.cost_price}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Stock Units</label>
                <input
                  type="number"
                  step="0.01"
                  name="stock_quantity"
                  placeholder="0.00"
                  value={formData.stock_quantity}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm text-text-main"
                />
              </div>
              <div>
                <label className="text-xs font-bold text-text-muted uppercase tracking-wider block mb-1">Base Shots / Ratio</label>
                <input
                  type="number"
                  step="0.01"
                  name="shots_per_unit"
                  placeholder="1.00"
                  value={formData.shots_per_unit}
                  onChange={handleChange}
                  className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-sm text-text-main"
                />
              </div>
            </div>

            {/* ======================================================= */}
            {/* PRODUCT VARIANTS / PORTIONS SECTION */}
            {/* ======================================================= */}
            <div className="p-4 bg-bg-main rounded-2xl border border-border-light space-y-3">
              <div className="flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <Layers size={18} className="text-brand-orange" />
                  <div>
                    <h3 className="text-sm font-bold text-text-main leading-tight">Portions & Variants (Optional)</h3>
                    <p className="text-[11px] text-text-muted">If none are defined, the product is sold as a single item at base price.</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={addVariant}
                  className="px-3 py-1.5 bg-brand-orange-light text-brand-orange hover:bg-brand-orange hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-sm"
                >
                  <Plus size={14} /> Add Portion
                </button>
              </div>

              {variants.length > 0 && (
                <div className="space-y-2 pt-2">
                  <div className="grid grid-cols-12 gap-2 text-[10px] font-bold text-text-muted uppercase tracking-wider px-1">
                    <span className="col-span-5">Portion / Size Name</span>
                    <span className="col-span-3">Price (Nfk)</span>
                    <span className="col-span-3">Pour / Ratio</span>
                    <span className="col-span-1 text-center">Del</span>
                  </div>

                  {variants.map((variant, index) => (
                    <div key={index} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-5">
                        <input
                          type="text"
                          required
                          placeholder="e.g. Pint, Half, Shot"
                          value={variant.variant_name}
                          onChange={(e) => updateVariant(index, 'variant_name', e.target.value)}
                          className="w-full p-2.5 bg-surface border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs font-bold text-text-main"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="0.01"
                          required
                          placeholder="0.00"
                          value={variant.variant_price}
                          onChange={(e) => updateVariant(index, 'variant_price', e.target.value)}
                          className="w-full p-2.5 bg-surface border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs font-bold text-brand-orange"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="number"
                          step="0.01"
                          placeholder="1.0"
                          value={variant.shots_per_variant}
                          onChange={(e) => updateVariant(index, 'shots_per_variant', e.target.value)}
                          className="w-full p-2.5 bg-surface border border-border-light rounded-xl outline-none focus:border-brand-orange text-xs text-text-muted font-mono"
                          title="Fractional units or shots deducted per sale"
                        />
                      </div>
                      <div className="col-span-1 flex justify-center">
                        <button
                          type="button"
                          onClick={() => removeVariant(index)}
                          className="p-2 text-text-muted hover:text-red-500 rounded-lg transition-colors"
                          title="Remove Portion"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Active Toggle */}
            <div className="flex items-center gap-3 bg-gray-50/70 dark:bg-stone-800/40 p-4 rounded-xl border border-border-light">
              <input
                type="checkbox"
                id="active"
                name="active"
                checked={formData.active}
                onChange={handleChange}
                className="w-5 h-5 accent-brand-orange cursor-pointer"
              />
              <label htmlFor="active" className="text-xs font-bold text-text-main cursor-pointer uppercase tracking-wider">
                Visible on Waitstaff POS Grid
              </label>
            </div>

          </form>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-6 border-t border-border-light bg-gray-50/80 dark:bg-stone-800/60 flex justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-3 font-bold text-text-muted hover:bg-gray-200 dark:hover:bg-stone-800 rounded-xl text-xs transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="product-form"
            disabled={loading}
            className="px-6 py-3 bg-brand-orange text-white font-bold rounded-xl flex items-center gap-2 hover:bg-brand-orange-hover active:scale-95 shadow-md shadow-brand-orange/20 text-xs disabled:opacity-50 transition-all"
          >
            <Save size={16} /> {loading ? 'Saving...' : 'Save Product & Portions'}
          </button>
        </div>
      </div>
    </div>
  );
}