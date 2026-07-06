import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

type ToastItem = {
  id: number;
  message: string;
};

let nextId = 1;
const listeners = new Set<(message: ToastItem) => void>();

export function toast(message: string) {
  const item = { id: nextId++, message };
  for (const listener of listeners) listener(item);
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const listener = (item: ToastItem) => {
      setItems((current) => [...current, item]);
      window.setTimeout(() => {
        setItems((current) => current.filter((entry) => entry.id !== item.id));
      }, 3200);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <aside className="fixed right-4 top-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2">
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-[10px] px-4 py-3 text-sm"
            style={{
              background: "var(--surface-2)",
              border: "1px solid var(--border)",
              boxShadow: "0 8px 20px rgba(0, 0, 0, 0.32)",
            }}
          >
            {item.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </aside>
  );
}
