import { useTranslation } from 'react-i18next';

export default function VariantModal({ product, onClose, onSelect }) {
  const { t } = useTranslation();

  if (!product) return null;

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
      <div className="bg-bar-panel border border-bar-gold p-6 rounded-xl w-full max-w-sm text-center shadow-2xl">
        <h3 className="text-xl font-serif text-bar-gold mb-1">{t('select_variant')}</h3>
        <p className="font-bold mb-4">{product.name}</p>

        <div className="flex flex-col gap-3 max-h-[60vh] overflow-y-auto">
          {product.variants.map((variant) => (
            <button
              key={variant.id}
              onClick={() => onSelect(product, variant)}
              className="w-full p-4 rounded-lg bg-bar-gold/10 border border-bar-gold text-white flex justify-between items-center hover:bg-bar-gold/20 transition-colors"
            >
              <span>{variant.variant_name}</span>
              <span className="text-bar-gold font-bold">{variant.variant_price} Nfk</span>
            </button>
          ))}
        </div>

        <button
          onClick={onClose}
          className="mt-6 w-full p-3 rounded-lg border border-white/20 text-bar-muted hover:bg-white/5 transition-colors"
        >
          {t('cancel')}
        </button>
      </div>
    </div>
  );
}