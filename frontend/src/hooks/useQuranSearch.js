import { useRef, useState } from "react";
import { requestJson } from "../services/api.js";
import { SEARCH_PAGE_SIZE } from "../reader/config.js";

export function useQuranSearch({ edition, translationId }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchTotalResults, setSearchTotalResults] = useState(0);
  const [searchTotalAyas, setSearchTotalAyas] = useState(0);
  const [searchPage, setSearchPage] = useState(1);
  const [isSearching, setIsSearching] = useState(false);
  const [searchHasSubmitted, setSearchHasSubmitted] = useState(false);
  const [searchError, setSearchError] = useState("");
  const searchRequestRef = useRef(null);
  const searchHasSubmittedRef = useRef(searchHasSubmitted);
  searchHasSubmittedRef.current = searchHasSubmitted;

  const performSearch = async (query, pageNumber) => {
    const normalizedQuery = query.trim();
    setSearchHasSubmitted(true);
    if (!normalizedQuery) {
      searchRequestRef.current?.abort();
      searchRequestRef.current = null;
      setIsSearching(false);
      setSearchResults([]);
      setSearchTotalResults(0);
      setSearchTotalAyas(0);
      setSearchPage(1);
      setSearchError("Enter a word or phrase to search.");
      return;
    }

    searchRequestRef.current?.abort();
    const controller = new AbortController();
    searchRequestRef.current = controller;
    setIsSearching(true);
    setSearchPage(pageNumber);
    setSearchError("");
    try {
      const response = await requestJson(
        `/api/search?q=${encodeURIComponent(normalizedQuery)}&edition=${edition}&translation=${encodeURIComponent(translationId)}&page=${pageNumber}&pageSize=${SEARCH_PAGE_SIZE}`,
        controller.signal,
      );
      if (searchRequestRef.current === controller) {
        setSearchResults(response.results);
        setSearchTotalResults(response.totalResults ?? response.results.length);
        setSearchTotalAyas(
          response.totalAyas ??
            new Set(
              response.results.map((result) => `${result.sura}:${result.aya}`),
            ).size,
        );
      }
    } catch (requestError) {
      if (
        requestError.name !== "AbortError" &&
        searchRequestRef.current === controller
      ) {
        setSearchError(requestError.message);
      }
    } finally {
      if (searchRequestRef.current === controller) {
        searchRequestRef.current = null;
        setIsSearching(false);
      }
    }
  };

  const searchQuran = (event) => {
    event.preventDefault();
    void performSearch(searchQuery, 1);
  };

  const searchPageCount = Math.max(
    1,
    Math.ceil(searchTotalResults / SEARCH_PAGE_SIZE),
  );
  const changeSearchPage = (pageNumber) => {
    if (pageNumber >= 1 && pageNumber <= searchPageCount) {
      void performSearch(searchQuery, pageNumber);
    }
  };

  const updateSearchQuery = (query) => {
    searchRequestRef.current?.abort();
    searchRequestRef.current = null;
    setSearchQuery(query);
    setSearchResults([]);
    setSearchTotalResults(0);
    setSearchTotalAyas(0);
    setSearchPage(1);
    setSearchHasSubmitted(false);
    setSearchError("");
    setIsSearching(false);
  };

  return {
    searchQuery,
    searchResults,
    searchTotalResults,
    searchTotalAyas,
    searchPage,
    isSearching,
    searchHasSubmitted,
    searchHasSubmittedRef,
    searchError,
    searchQuran,
    searchPageCount,
    changeSearchPage,
    updateSearchQuery,
    setSearchHasSubmitted,
    setSearchError,
  };
}
