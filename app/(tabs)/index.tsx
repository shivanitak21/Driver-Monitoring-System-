import { GuardianHome } from "@/features/home/GuardianHome";
import { PassengerHome } from "@/features/home/PassengerHome";
import { useSessionStore } from "@/stores/useSessionStore";

export default function HomeTab() {
  const role = useSessionStore((state) => state.session?.role);
  if (role === "passenger") return <PassengerHome />;
  return <GuardianHome />;
}
