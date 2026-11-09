import { useTranslation } from 'react-i18next';

export default function VariantModal({ product, onClose, onSelect }) {
  const { t } = useTranslation();

  if (!product) return null;

  return (
    <div className="fixed inset-0 bg-text-main/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="bg-surface p-6 rounded-3xl w-full max-w-sm text-center shadow-2xl border border-border-light scale-in-center">

        <div className="w-16 h-16 bg-brand-orange-light rounded-full flex items-center justify-center mx-auto mb-4 text-brand-orange font-bold text-xl">
          BL
        </div>

        <h3 className="text-xl font-bold text-text-main mb-1">{t('select_variant')}</h3>
        <p className="text-text-muted font-medium mb-6">{product.name}</p>

        <div className="flex flex-col gap-3 max-h-[50vh] overflow-y-auto hide-scrollbar px-1">
          {product.variants.map((variant) => (
            <button
              key={variant.id}
              onClick={() => onSelect(product, variant)}
              className="w-full p-4 rounded-xl bg-bg-main border border-border-light text-text-main flex justify-between items-center hover:border-brand-orange hover:bg-brand-orange-light transition-all shadow-sm active:scale-95 group"
            >
              <span className="font-semibold group-hover:text-brand-orange">{variant.variant_name}</span>
              <span className="font-bold text-brand-orange">${variant.variant_price}</span>
            </button>
          ))}
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full p-4 rounded-xl font-bold text-text-muted hover:bg-border-light transition-colors active:scale-95"
        >
          {t('cancel')}
        </button>
      </div>
    </div>
  );
}