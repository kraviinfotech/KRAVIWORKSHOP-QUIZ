import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Student from "./Student.jsx";
import Admin from "./Admin.jsx";
import "./styles.css";

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const admin = hash === "#admin";
  return (
    <>
      <header>
        <strong>💻 Kravi Infotech Quiz Test</strong>
        <a href={admin ? "#" : "#admin"}>{admin ? "Student Portal" : "Admin"}</a>
      </header>
      {admin ? <Admin /> : <Student />}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
