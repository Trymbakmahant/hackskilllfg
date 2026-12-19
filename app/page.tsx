import { Workspace } from "./ui/workspace";

export default function Home() {
  return <Workspace currentYear={new Date().getFullYear()} />;
}
