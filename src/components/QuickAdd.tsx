"use client";
import { useCart } from "./cart/CartProvider";
import { Icon } from "./Icon";

// First tap adds the item and opens the bag. After that the card shows a live − qty + stepper.
export function QuickAdd({ slug, name, disabled }: { slug: string; name: string; disabled?: boolean }) {
  const { add, setQty, lines, products } = useCart();
  const qty = lines.find((l) => l.slug === slug)?.qty ?? 0;
  const stock = products.find((p) => p.slug === slug)?.stock ?? 0;

  if (qty > 0 && !disabled) {
    return (
      <div className="qstep" role="group" aria-label={`${name} in your bag`}>
        <button type="button" onClick={() => setQty(slug, qty - 1)} aria-label={qty === 1 ? `Remove ${name} from bag` : `One less ${name}`}>
          <Icon name="minus" size={16} />
        </button>
        <output aria-live="polite">{qty}</output>
        <button type="button" onClick={() => add(slug, 1, { silent: true })} aria-label={`One more ${name}`} disabled={qty >= stock}>
          <Icon name="plus" size={16} />
        </button>
      </div>
    );
  }

  return (
    <button type="button" className="quick-add" onClick={() => add(slug, 1)} disabled={disabled} aria-label={disabled ? `${name} is sold out` : `Add ${name} to bag`}>
      <Icon name="plus" size={18} />
    </button>
  );
}
