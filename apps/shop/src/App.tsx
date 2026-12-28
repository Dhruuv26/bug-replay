import { useState, type FormEvent } from "react";

const products = [
  { id: "notebook", name: "Ruled notebook", price: 120 },
  { id: "pen", name: "Gel pen, pack of 5", price: 90 },
  { id: "folder", name: "Document folder", price: 60 },
];
const coupons: Record<string, { percent: number }> = { SAVE10: { percent: 10 } };
type Item = (typeof products)[number] & { key: number };

export function App() {
  const [cart, setCart] = useState<Item[]>([]);
  const [off, setOff] = useState(0);
  const [message, setMessage] = useState("");
  const subtotal = cart.reduce((sum, i) => sum + i.price, 0);

  function add(p: (typeof products)[number]) {
    setCart([...cart, { ...p, key: Date.now() }]);
  }
  function remove(key: number) {
    const next = cart.filter((i) => i.key !== key);
    // BUG 2: reduce with no initial value throws on an empty array
    next.map((i) => i.price).reduce((a, b) => a + b);
    setCart(next);
  }
  function applyCoupon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get("code")).trim().toUpperCase();
    // BUG 1: unknown codes are undefined
    setOff(coupons[code].percent);
    setMessage(`${code} applied.`);
  }
  async function checkDelivery(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pin = String(new FormData(e.currentTarget).get("pin"));
    // BUG 3: failed responses are never handled
    const res = await fetch(`/shipping/${encodeURIComponent(pin)}.json`);
    const { days } = await res.json();
    setMessage(`Delivery to ${pin} takes ${days} days.`);
  }
  function placeOrder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name")).trim();
    // BUG 4: assumes every name has a second word
    const initial = name.split(" ")[1][0].toUpperCase();
    setMessage(`Order placed for ${name.split(" ")[0]} ${initial}.`);
    setCart([]);
  }

  return (
    <main>
      <h1>Corner Stationery</h1>
      <p className="note">Demo shop with deliberate bugs. Nothing is sold here.</p>

      <h2>Products</h2>
      <ul>
        {products.map((p) => (
          <li key={p.id}>
            <span>{p.name}</span><span>₹{p.price}</span>
            <button aria-label={`Add ${p.name}`} onClick={() => add(p)}>Add</button>
          </li>
        ))}
      </ul>

      <h2>Cart</h2>
      {cart.length === 0 ? <p>Your cart is empty. Add a product above.</p> : (
        <ul>
          {cart.map((i) => (
            <li key={i.key}>
              <span>{i.name}</span><span>₹{i.price}</span>
              <button aria-label={`Remove ${i.name}`} onClick={() => remove(i.key)}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <p><strong>Total: ₹{Math.round(subtotal * (1 - off / 100))}</strong></p>

      <form onSubmit={applyCoupon}>
        <label>Coupon code <input name="code" required /></label>
        <button>Apply coupon</button>
      </form>
      <form onSubmit={checkDelivery}>
        <label>PIN code <input name="pin" inputMode="numeric" required /></label>
        <button>Check delivery</button>
      </form>
      <form onSubmit={placeOrder}>
        <label>Full name <input name="name" autoComplete="name" required /></label>
        <button disabled={cart.length === 0}>Place order</button>
      </form>
      <p role="status" data-mask>{message}</p>
    </main>
  );
}
