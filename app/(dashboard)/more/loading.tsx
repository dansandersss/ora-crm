import { PageLoader } from "@/components/ui/PageLoader";
import "@/components/ui/Workspace.css";

export default function MoreLoading() {
  return <div className="more-page"><PageLoader label="Se încarcă spațiul ORA…"/></div>;
}
