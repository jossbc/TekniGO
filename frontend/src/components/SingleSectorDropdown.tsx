import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export type SingleSectorOption = {
  value: string;
  label: string;
  badge?: string;
};

type SingleSectorDropdownProps = {
  id?: string;
  value: string;
  options: SingleSectorOption[];
  disabled?: boolean;
  placeholder: string;
  otherLabel?: string;
  onChange: (value: string) => void;
};

export default function SingleSectorDropdown({
  id,
  value,
  options,
  disabled = false,
  placeholder,
  otherLabel = "Otro (escribir sector manualmente)",
  onChange,
}: SingleSectorDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayText = disabled
    ? `-- ${placeholder} --`
    : value === "__OTRO__"
      ? otherLabel
      : selectedOption
        ? selectedOption.label
        : `-- ${placeholder} --`;

  function choose(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: "100%",
          height: 46,
          minHeight: 46,
          padding: "0 14px",
          borderRadius: 10,
          border: "1px solid #dce2eb",
          fontSize: "0.85rem",
          background: disabled ? "#f3f4f6" : "#fff",
          color: disabled || !value ? "#6b7280" : "#111827",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          textAlign: "left",
          cursor: disabled ? "not-allowed" : "pointer",
          fontWeight: 400,
          boxSizing: "border-box",
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
          {displayText}
        </span>
        <ChevronDown size={16} style={{ flexShrink: 0, color: "#6b7280" }} />
      </button>

      {open && !disabled && (
        <div
          role="listbox"
          aria-multiselectable="false"
          style={{
            position: "absolute",
            top: "calc(100% + 4px)",
            left: 0,
            right: 0,
            zIndex: 40,
            background: "#fff",
            border: "1px solid #cbd5e1",
            borderRadius: 10,
            boxShadow: "0 10px 25px rgba(15, 23, 42, 0.14)",
            maxHeight: 270,
            overflowY: "auto",
            padding: "0.5rem",
          }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <div
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                onClick={() => choose(opt.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    choose(opt.value);
                  }
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "8px 10px",
                  borderRadius: 8,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  background: isSelected ? "#eff6ff" : "transparent",
                  color: isSelected ? "#1d4ed8" : "#111827",
                  fontWeight: isSelected ? 600 : 400,
                  transition: "background-color 0.12s",
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <input
                    type="radio"
                    readOnly
                    tabIndex={-1}
                    checked={isSelected}
                    style={{
                      width: 16,
                      height: 16,
                      margin: 0,
                      accentColor: "#2563eb",
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{opt.label}</span>
                </span>
                {opt.badge && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      color: "#15803d",
                      flexShrink: 0,
                    }}
                  >
                    <Check size={14} /> {opt.badge}
                  </span>
                )}
              </div>
            );
          })}

          <div style={{ borderTop: "1px solid #f1f5f9", marginTop: 6, paddingTop: 6 }}>
            <div
              role="option"
              aria-selected={value === "__OTRO__"}
              tabIndex={0}
              onClick={() => choose("__OTRO__")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  choose("__OTRO__");
                }
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "8px 10px",
                borderRadius: 8,
                fontSize: "0.85rem",
                cursor: "pointer",
                background: value === "__OTRO__" ? "#eff6ff" : "transparent",
                color: "#2563eb",
                fontWeight: 600,
              }}
            >
              <input
                type="radio"
                readOnly
                tabIndex={-1}
                checked={value === "__OTRO__"}
                style={{
                  width: 16,
                  height: 16,
                  margin: 0,
                  accentColor: "#2563eb",
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              />
              <span>{otherLabel}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}