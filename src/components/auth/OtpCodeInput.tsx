import React, { useRef, useEffect } from 'react';

interface OtpCodeInputProps {
  value: string;
  onChange: (nextCode: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

export const OtpCodeInput: React.FC<OtpCodeInputProps> = ({
  value,
  onChange,
  disabled = false,
  autoFocus = true,
}) => {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, idx) => value[idx] || '');

  useEffect(() => {
    if (autoFocus && inputsRef.current[0]) {
      inputsRef.current[0].focus();
    }
  }, [autoFocus]);

  const setDigitAt = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    // Handle pasting or typing multiple digits
    if (clean.length > 1) {
      const next = [...digits];
      for (let offset = 0; offset < clean.length && index + offset < 6; offset++) {
        next[index + offset] = clean[offset];
      }
      onChange(next.join('').slice(0, 6));
      const focusIdx = Math.min(5, index + clean.length);
      inputsRef.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean[0];
    onChange(next.join(''));
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        const next = [...digits];
        next[index] = '';
        onChange(next.join(''));
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = '';
        onChange(next.join(''));
        inputsRef.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputsRef.current[index + 1]?.focus();
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    onChange(pasted);
    const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
    inputsRef.current[focusIdx]?.focus();
  };

  return (
    <div
      className="flex items-center justify-center gap-2 sm:gap-2.5"
      role="group"
      aria-label="6-digit NIET verification code"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          disabled={disabled}
          value={digit}
          aria-label={`Digit ${index + 1} of 6`}
          onChange={(e) => setDigitAt(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.currentTarget.select()}
          className="w-11 h-12 sm:w-12 sm:h-14 neu-input text-center font-mono text-lg sm:text-xl font-bold text-[var(--neu-heading)] tabular-nums disabled:opacity-50"
        />
      ))}
    </div>
  );
};
