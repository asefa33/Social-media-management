"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getCompanies,
  getActiveCompanyId,
  setActiveCompanyId,
} from "./company";

export function useActiveCompany() {
  const [companies, setCompanies] = useState([]);
  const [activeCompanyId, setActiveCompanyIdState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    setError("");
    const storedId = getActiveCompanyId();
    setActiveCompanyIdState(null);

    try {
      const data = await getCompanies();
      const list = Array.isArray(data?.companies) ? data.companies : [];

      setCompanies(list);

      const activeCompanies = list.filter(
        (company) => company.companyStatus === "active"
      );
      const preferred = activeCompanies.find(
        (company) => String(company.companyId) === String(storedId)
      );
      const nextCompany = preferred || activeCompanies[0] || null;
      const nextId = nextCompany ? String(nextCompany.companyId) : null;

      setActiveCompanyIdState(nextId);
      setActiveCompanyId(nextId);
    } catch (loadError) {
      setCompanies([]);
      setActiveCompanyIdState(null);
      setActiveCompanyId(null);
      setError(loadError.message || "Could not load companies");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies, refreshKey]);

  const activeCompany = useMemo(
    () =>
      companies.find(
        (company) => String(company.companyId) === String(activeCompanyId)
      ) || null,
    [companies, activeCompanyId]
  );

  const setActiveCompany = (companyId) => {
    const requestedId = companyId ? String(companyId) : null;
    const nextId = companies.some(
      (company) =>
        company.companyStatus === "active" &&
        String(company.companyId) === requestedId
    )
      ? requestedId
      : null;
    setActiveCompanyIdState(nextId);
    setActiveCompanyId(nextId);
  };

  const refreshCompanies = () => setRefreshKey((value) => value + 1);

  return {
    companies,
    activeCompany,
    activeCompanyId,
    setActiveCompany,
    refreshCompanies,
    loading,
    error,
  };
}
