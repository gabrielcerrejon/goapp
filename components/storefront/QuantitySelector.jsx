"use client";

import { useState, useRef, useEffect } from "react";

export default function QuantitySelector({ quantity, max, onChange }) {
  const [isThrottled, setIsThrottled] = useState(false);
  const throttleTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
    };
  }, []);

  const triggerChange = (newVal) => {
    if (isThrottled) return;
    setIsThrottled(true);
    onChange(newVal);
    if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
    throttleTimerRef.current = setTimeout(() => {
      setIsThrottled(false);
    }, 120);
  };

  const handleDecrement = () => {
    if (quantity > 1 && !isThrottled) triggerChange(quantity - 1);
  };

  const handleIncrement = () => {
    if (quantity < max && !isThrottled) triggerChange(quantity + 1);
  };

  return (
    <div className="flex items-center border border-black/25 dark:border-white/25 rounded-none w-max bg-white dark:bg-[#0A1128]">
      <button 
        type="button"
        onClick={handleDecrement}
        disabled={quantity <= 1 || isThrottled}
        className="px-2.5 py-1 lg:px-3.5 lg:py-1.5 text-zinc-700 dark:text-zinc-200 hover:text-[#FF5E00] dark:hover:text-[#FF5E00] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors font-mono font-bold text-sm lg:text-base cursor-pointer disabled:cursor-not-allowed"
      >
        -
      </button>
      <span className="px-3 py-1 lg:py-1.5 text-xs lg:text-sm font-mono font-bold border-x border-black/20 dark:border-white/20 min-w-[2.5rem] text-center text-zinc-900 dark:text-white select-none">
        {quantity}
      </span>
      <button 
        type="button"
        onClick={handleIncrement}
        disabled={quantity >= max || isThrottled}
        className="px-2.5 py-1 lg:px-3.5 lg:py-1.5 text-zinc-700 dark:text-zinc-200 hover:text-[#FF5E00] dark:hover:text-[#FF5E00] hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 transition-colors font-mono font-bold text-sm lg:text-base cursor-pointer disabled:cursor-not-allowed"
      >
        +
      </button>
    </div>
  );
}
