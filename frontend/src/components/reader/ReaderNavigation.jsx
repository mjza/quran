import { Dropdown } from "../controls/Dropdown.jsx";

export function ReaderNavigation(props) {
  const {
    t,
    location,
    mobileNavigationMode,
    setMobileNavigationMode,
    setMobilePageError,
    currentJuz,
    numberFormatter,
    juzStarts,
    changeJuz,
    setMobilePanel,
    hezbStarts,
    currentHezbPortion,
    changeHezbPortion,
    isRtlLanguage,
    uiLanguage,
    suras,
    currentSura,
    navigate,
    submitLocation,
    pageInput,
    setPageInput,
    mobilePageError,
    submitMobilePage,
    HEZB_PORTION_FRACTIONS,
  } = props;
  return (
          <div className="control-navigation">
            <div className="panel-heading">
              <span className="eyebrow">{t("READING POSITION")}</span>
              <span className="position-badge">
                {location.sura}:{location.aya}
              </span>
            </div>

            <div
              className="mobile-navigation-tabs"
              aria-label={t("Navigation type")}
            >
              {[
                ["sura", t("Sura")],
                ["aya", t("Aya")],
                ["page", t("Page")],
                ["juz", t("Juz")],
              ].map(([mode, label]) => (
                <button
                  type="button"
                  key={mode}
                  aria-pressed={mobileNavigationMode === mode}
                  onClick={() => {
                    setMobileNavigationMode(mode);
                    setMobilePageError("");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div
              className="mobile-navigation-controls"
              data-navigation-mode={mobileNavigationMode}
            >
              <div className="location-form" data-navigation-mode="juz">
                <label className="field-label" htmlFor="juz-select">
                  {t("Juz")}
                </label>
                <Dropdown
                  id="juz-select"
                  value={String(currentJuz)}
                  label={t("Juz")}
                  searchPlaceholder={t("Search")}
                  emptyMessage={t("No results found.")}
                  options={juzStarts.map((juz) => ({
                    value: String(juz.number),
                    label: `${t("Juz")} ${numberFormatter.format(juz.number)}`,
                    searchText: `${t("Juz")} ${numberFormatter.format(juz.number)} ${juz.number}`,
                  }))}
                  onChange={(value) => {
                    changeJuz(value);
                    setMobilePanel(null);
                  }}
                />
              </div>

              <div className="location-form" data-navigation-mode="juz">
                <label className="field-label" htmlFor="hezb-select">
                  {t("Hezb")}
                </label>
                <Dropdown
                  id="hezb-select"
                  value={String(currentHezbPortion)}
                  label={t("Hezb")}
                  searchPlaceholder={t("Search")}
                  emptyMessage={t("No results found.")}
                  options={hezbStarts.map((portion) => {
                    const hezbLabel = `${t("Hezb")} ${numberFormatter.format(portion.hizb)}`;
                    const fraction = HEZB_PORTION_FRACTIONS[portion.quarter];
                    const label =
                      fraction && isRtlLanguage(uiLanguage)
                        ? `${fraction} ${hezbLabel}`
                        : `${hezbLabel}${fraction ? ` ${fraction}` : ""}`;
                    return {
                      value: String(portion.number),
                      label,
                      searchText: `${label} ${portion.number}`,
                    };
                  })}
                  onChange={(value) => {
                    changeHezbPortion(value);
                    setMobilePanel(null);
                  }}
                />
              </div>

              <div className="location-form" data-navigation-mode="sura">
                <label className="field-label" htmlFor="sura-select">
                  {t("Sura")}
                </label>
                <Dropdown
                  id="sura-select"
                  value={String(currentSura?.number || "")}
                  label={t("Sura")}
                  searchPlaceholder={t("Search suras")}
                  emptyMessage={t("No results found.")}
                  options={suras.map((sura) => {
                    const label = `${String(sura.number).padStart(3, "0")} · ${sura.name}`;
                    return {
                      value: String(sura.number),
                      label,
                      searchText: `${sura.number} ${sura.name} ${sura.arabicName}`,
                    };
                  })}
                  onChange={(value) => {
                    navigate(Number(value), 1);
                    setMobilePanel(null);
                  }}
                />
              </div>

              <form
                className="location-form"
                data-navigation-mode="aya"
                key={`${location.sura}:${location.aya}`}
                onSubmit={submitLocation}
              >
                <label className="field-label" htmlFor="sura-input">
                  {t("Go to aya")}
                </label>
                <div className="location-fields">
                  <input
                    id="sura-input"
                    name="sura"
                    type="number"
                    min="1"
                    max="114"
                    defaultValue={location.sura}
                    aria-label={t("Sura number")}
                  />
                  <span>:</span>
                  <input
                    name="aya"
                    type="number"
                    min="1"
                    max={currentSura?.ayaCount}
                    defaultValue={location.aya}
                    aria-label={t("Aya number")}
                  />
                  <button className="go-button" type="submit">
                    {t("Go")}
                  </button>
                </div>
              </form>

              <form
                className="location-form mobile-page-form"
                data-navigation-mode="page"
                onSubmit={submitMobilePage}
              >
                <label className="field-label" htmlFor="mobile-page-input">
                  {t("Page")}
                </label>
                <div className="location-fields">
                  <input
                    id="mobile-page-input"
                    type="text"
                    inputMode="numeric"
                    value={pageInput}
                    onChange={(event) => {
                      setPageInput(event.target.value);
                      setMobilePageError("");
                    }}
                    aria-label={t("Page number")}
                  />
                  <button className="go-button" type="submit">
                    {t("Go")}
                  </button>
                </div>
                {mobilePageError && (
                  <div className="navigation-error" role="alert">
                    {t(mobilePageError)}
                  </div>
                )}
              </form>
            </div>
          </div>
  );
}
