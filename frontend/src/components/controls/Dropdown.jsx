import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { COUNTRY_FLAG_ASSETS } from "../../flagAssets.js";
import "./Dropdown.css";

export function Dropdown({
  id,
  value,
  options,
  onChange,
  label,
  searchPlaceholder,
  emptyMessage,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState(null);
  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const optionRefs = useRef([]);
  const selectedOption = options.find((option) => option.value === value);
  const filteredOptions = options.filter((option) =>
    option.searchText
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase()),
  );
  const listboxId = `${id}-listbox`;

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPosition(null);
      return;
    }

    const updateMenuPosition = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) {
        return;
      }

      const triggerRect = trigger.getBoundingClientRect();
      const menuHeight = menu.getBoundingClientRect().height;
      const spaceBelow = Math.max(
        0,
        window.innerHeight - triggerRect.bottom - 12,
      );
      const spaceAbove = Math.max(0, triggerRect.top - 12);
      const opensAbove = spaceBelow < menuHeight && spaceAbove > spaceBelow;

      setMenuPosition({
        left: triggerRect.left,
        width: triggerRect.width,
        top: opensAbove ? "auto" : triggerRect.bottom + 4,
        bottom: opensAbove ? window.innerHeight - triggerRect.top + 4 : "auto",
        maxHeight: opensAbove ? spaceAbove : spaceBelow,
      });
    };

    updateMenuPosition();
    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const closeOnOutsideClick = (event) => {
      if (!containerRef.current?.contains(event.target)) {
        setIsOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("pointerdown", closeOnOutsideClick);
    searchRef.current?.focus({ preventScroll: true });
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [isOpen]);

  const closeMenu = () => {
    setIsOpen(false);
    setQuery("");
    triggerRef.current?.focus();
  };

  const selectOption = (option) => {
    if (!option || option.disabled) {
      return;
    }
    onChange(option.value);
    closeMenu();
  };

  const focusOption = (index) => {
    if (!filteredOptions.length) {
      return;
    }
    const direction = index >= activeIndex ? 1 : -1;
    let nextIndex = Math.max(0, Math.min(index, filteredOptions.length - 1));
    while (filteredOptions[nextIndex]?.disabled) {
      nextIndex += direction;
      if (nextIndex < 0 || nextIndex >= filteredOptions.length) {
        return;
      }
    }
    setActiveIndex(nextIndex);
    optionRefs.current[nextIndex]?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const selectedIndex = filteredOptions.findIndex(
        (option) => option.value === value,
      );
      setActiveIndex(Math.max(0, selectedIndex));
      setIsOpen(true);
    }
  };

  return (
    <div
      className="dropdown"
      ref={containerRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setIsOpen(false);
          setQuery("");
        }
      }}
    >
      <button
        className="dropdown-trigger"
        id={id}
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={handleTriggerKeyDown}
      >
        {selectedOption?.flagCode &&
          COUNTRY_FLAG_ASSETS[selectedOption.flagCode] && (
            <img
              className="flag-select-flag"
              src={COUNTRY_FLAG_ASSETS[selectedOption.flagCode]}
              alt=""
            />
          )}
        <span className="dropdown-value">{selectedOption?.label || value}</span>
        {selectedOption?.suffix && (
          <span className="dropdown-suffix" aria-hidden="true">
            {selectedOption.suffix}
          </span>
        )}
        <svg
          className="dropdown-chevron"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <path
            d="m3.5 5.5 4.5 5 4.5-5"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      </button>
      {isOpen && (
        <div className="dropdown-menu" ref={menuRef} style={menuPosition}>
          <input
            className="dropdown-search"
            ref={searchRef}
            type="search"
            value={query}
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                closeMenu();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                focusOption(0);
              } else if (event.key === "Enter" && filteredOptions.length) {
                event.preventDefault();
                selectOption(
                  filteredOptions.find((option) => !option.disabled),
                );
              }
            }}
          />
          <div
            className="dropdown-options"
            id={listboxId}
            role="listbox"
            aria-label={label}
          >
            {filteredOptions.length ? (
              filteredOptions.map((option, index) => (
                <button
                  className={`dropdown-option${
                    option.value === value ? " selected" : ""
                  }${option.popular ? " popular-translation" : ""}`}
                  key={option.value}
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  type="button"
                  disabled={option.disabled}
                  role="option"
                  aria-selected={option.value === value}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onClick={() => selectOption(option)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      focusOption(index + 1);
                    } else if (event.key === "ArrowUp") {
                      event.preventDefault();
                      if (index === 0) {
                        searchRef.current?.focus();
                      } else {
                        focusOption(index - 1);
                      }
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      closeMenu();
                    }
                  }}
                >
                  {option.flagCode && COUNTRY_FLAG_ASSETS[option.flagCode] && (
                    <img
                      className="flag-select-flag"
                      src={COUNTRY_FLAG_ASSETS[option.flagCode]}
                      alt=""
                    />
                  )}
                  <span className="dropdown-option-label">{option.label}</span>
                  {option.suffix && (
                    <span className="dropdown-suffix" aria-hidden="true">
                      {option.suffix}
                    </span>
                  )}
                </button>
              ))
            ) : (
              <div className="dropdown-empty" role="status">
                {emptyMessage}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

