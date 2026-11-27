import { useTranslation } from 'react-i18next';
import useVenueStore from '../store/venueStore';

export default function VariantModal({ product, onClose, onSelect }) {
  const { t } = useTranslation();
  const venueName = useVenueStore((state) => state.venueName);
  const venueInitials = (venueName || 'ZP').substring(0, 2).toUpperCase();

  if (!product) return null;

  return (
    <div className="fixed inset-0 bg-text-main/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-6 rounded-[2.5rem] w-full max-w-sm text-center shadow-2xl border border-border-light scale-in-center">

        <div className="w-16 h-16 bg-brand-orange-light rounded-2xl flex items-center justify-center mx-auto mb-3 text-brand-orange font-bold text-xl shadow-sm border border-brand-orange/20">
          {venueInitials}
        </div>

        <h3 className="text-xl font-bold text-text-main mb-1">{t('select_variant') || 'Select Serving Portion'}</h3>
        <p className="text-text-muted text-xs font-medium mb-6">{product.name}</p>

        <div className="flex flex-col gap-2.5 max-h-[50vh] overflow-y-auto hide-scrollbar px-1">
          {product.variants?.map((variant) => (
            <button
              key={variant.id}
              onClick={() => onSelect(product, variant)}
              className="w-full p-4 rounded-2xl bg-bg-main border border-border-light text-text-main flex justify-between items-center hover:border-brand-orange hover:bg-brand-orange-light transition-all shadow-sm active:scale-95 group"
            >
              <span className="font-bold text-sm text-text-main group-hover:text-brand-orange">
                {variant.variant_name}
              </span>
              <span className="font-extrabold text-brand-orange font-mono text-base">
                {parseFloat(variant.variant_price).toFixed(2)} Nfk
              </span>
            </button>
          ))}
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full py-3.5 rounded-xl font-bold text-xs text-text-muted hover:bg-border-light transition-colors active:scale-95"
        >
          {t('cancel') || 'Cancel'}
        </button>
      </div>
    </div>
  );
}