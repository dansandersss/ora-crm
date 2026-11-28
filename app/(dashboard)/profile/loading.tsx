import { PageLoader } from "@/components/ui/PageLoader";
import "@/components/ui/Workspace.css";

export default function ProfileLoading() {
  return <div className="employee-page"><PageLoader label="Se încarcă profilul…"/></div>;
}
