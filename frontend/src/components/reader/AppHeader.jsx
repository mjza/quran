export function AppHeader(props) {
  const {
    t,
    isRtlLanguage,
    uiLanguage,
    navigate,
  } = props;
  return (
<header
        className="topbar"
        dir={isRtlLanguage(uiLanguage) ? "rtl" : "ltr"}
      >
        <a
          className="brand"
          href="#1:1"
          aria-label={t("Almubin home")}
          onClick={(event) => {
            event.preventDefault();
            navigate(1, 1);
          }}
        >
          <span className="brand-mark" aria-hidden="true"></span>
          <span>
            <strong>Al-Mubin</strong>
            <small>{t("Recite & Listen to Quran")} ۞</small>
          </span>
        </a>
        <div className="topbar-meta">
          <span>
            <strong>۞ تِلْكَ ءَايَٰتُ ٱلْكِتَٰبِ ٱلْمُبِينِ ۞</strong>
            <small>۞ {t("These are the verses of the clear Quran.")} ۞</small>
          </span>
        </div>
      </header>
  );
}
