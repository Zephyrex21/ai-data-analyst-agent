import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Landing } from "../components/Landing";
import { Footer } from "../components/Footer";

export function HomePage() {
  const navigate = useNavigate();
  const topRef = useRef<HTMLDivElement>(null);

  // Supports arriving at /#features (e.g. clicked from the tool page) by
  // scrolling to the right section once this page has actually mounted.
  useEffect(() => {
    if (window.location.hash) {
      const id = window.location.hash.slice(1);
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    }
  }, []);

  function scrollToTop() {
    topRef.current?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  function handleNavigate(id: string) {
    if (id === "top") {
      scrollToTop();
      return;
    }
    if (id === "tool") {
      navigate("/app");
      return;
    }
    document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="flagship-home">
      <div ref={topRef} className="landing-top-anchor" />
      <Navbar onNavigate={handleNavigate} variant="home" />
      <Landing onTryDemo={() => navigate("/app")} />
      <Footer onBackToTop={scrollToTop} />
    </div>
  );
}
