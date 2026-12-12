import RequireAuth from "../../components/auth/RequireAuth";
import CompanyShell from "../../components/company/CompanyShell";

export default function CompanyLayout({ children }) {
  return (
    <RequireAuth requiredRole="any">
      <CompanyShell>{children}</CompanyShell>
    </RequireAuth>
  );
}
