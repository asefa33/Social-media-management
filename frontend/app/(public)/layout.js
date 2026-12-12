
import Navbar from "./components/Navbar";
import PageTransition from "../../components/ui/PageTransition";

export default function PublicLayout({ children }) {
  return (
    <>
      <Navbar />
      <PageTransition>{children}</PageTransition>
    </>
  );
}
