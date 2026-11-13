import { useState, useEffect } from 'react';
import { X, Plus, Trash2, Save, Image as ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';

export default function ProductFormModal({ isOpen, onClose, productToEdit = null, categories = [], onSuccess }) {
  const [formData, setFormData] = useState({
    name: '', category: '', kitchen: '', price: '', cost_price: '', stock_quantity: '', shots_per_unit: '1', active: true, image: null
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
        active: productToEdit.active,
        image: null,
      });
      setVariants(productToEdit.variants || []);
    } else {
      setFormData({ name: '', category: '', kitchen: '', price: '', cost_price: '', stock_quantity: '', shots_per_unit: '1', active: true, image: null });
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

  const addVariant = () => setVariants([...variants, { variant_name: '', variant_price: '', shots_per_variant: '1' }]);
  const updateVariant = (index, field, value) => {
    const newVariants = [...variants];
    newVariants[index][field] = value;
    setVariants(newVariants);
  };
  const removeVariant = (index) => setVariants(variants.filter((_, i) => i !== index));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = new FormData();
      payload.append('name', formData.name);
      payload.append('price', formData.price);
      payload.append('cost_price', formData.cost_price || 0);
      payload.append('stock_quantity', formData.stock_quantity || 0);
      payload.append('shots_per_unit', formData.shots_per_unit || 1);
      payload.append('active', formData.active ? 'True' : 'False');
      if (formData.category) payload.append('category', formData.category);
      if (formData.kitchen) payload.append('kitchen', formData.kitchen);
      if (formData.image instanceof File) payload.append('image', formData.image);

      if (productToEdit) {
        await api.patch(`products/${productToEdit.id}/`, payload, { headers: { 'Content-Type': 'multipart/form-data' } });
        toast.success('Product updated successfully!');
      } else {
        await api.post('products/', payload, { headers: { 'Content-Type': 'multipart/form-data' } });
        toast.success('Product created successfully!');
      }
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

        <div className="px-6 py-4 border-b border-border-light flex justify-between items-center bg-gray-50 dark:bg-stone-800 shrink-0">
          <h2 className="text-xl font-bold text-text-main">{productToEdit ? 'Edit Product' : 'Add New Product'}</h2>
          <button onClick={onClose} className="p-2 text-text-muted hover:text-red-500 rounded-full"><X size={20} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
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
                <label className="text-sm font-bold text-text-main block mb-1">Product Image</label>
                <input type="file" name="image" accept="image/*" onChange={handleChange} className="text-sm text-text-muted cursor-pointer" />
              </div>
            </div>

            {/* Basic Info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-sm font-bold text-text-main">Name *</label>
                <input type="text" name="name" required value={formData.name} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" />
              </div>
              <div>
                <label className="text-sm font-bold text-text-main">Category</label>
                <select name="category" value={formData.category} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main">
                  <option value="">-- None --</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="text-sm font-bold text-text-main">Kitchen / Bar Station</label>
                <select name="kitchen" value={formData.kitchen} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main">
                  <option value="">-- Default Station --</option>
                  {kitchens.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}
                </select>
              </div>
            </div>

            {/* Pricing & Stock */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="text-sm font-bold text-text-main">Price (Nfk) *</label><input type="number" step="0.01" name="price" required value={formData.price} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" /></div>
              <div><label className="text-sm font-bold text-text-main">Cost Price (Nfk)</label><input type="number" step="0.01" name="cost_price" value={formData.cost_price} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" /></div>
              <div><label className="text-sm font-bold text-text-main">Stock Quantity</label><input type="number" step="0.01" name="stock_quantity" value={formData.stock_quantity} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" /></div>
              <div><label className="text-sm font-bold text-text-main">Shots Per Unit</label><input type="number" step="0.01" name="shots_per_unit" value={formData.shots_per_unit} onChange={handleChange} className="w-full p-3 bg-bg-main border border-border-light rounded-xl outline-none focus:border-brand-orange text-text-main" /></div>
            </div>

            <div className="flex items-center gap-3 bg-gray-50 dark:bg-stone-800 p-4 rounded-xl border border-border-light">
              <input type="checkbox" id="active" name="active" checked={formData.active} onChange={handleChange} className="w-5 h-5 accent-brand-orange" />
              <label htmlFor="active" className="font-bold text-text-main cursor-pointer">Active / Visible on POS</label>
            </div>

          </form>
        </div>

        <div className="p-6 border-t border-border-light bg-gray-50 dark:bg-stone-800 flex justify-end gap-3 shrink-0">
          <button type="button" onClick={onClose} className="px-6 py-3 font-bold text-text-muted hover:bg-gray-200 rounded-xl transition-colors">Cancel</button>
          <button type="submit" form="product-form" disabled={loading} className="px-6 py-3 bg-brand-orange text-white font-bold rounded-xl flex items-center gap-2 hover:bg-brand-orange-hover active:scale-95 shadow-md shadow-brand-orange/20 disabled:opacity-50">
            <Save size={18} /> {loading ? 'Saving...' : 'Save Product'}
          </button>
        </div>
      </div>
    </div>
  );
}