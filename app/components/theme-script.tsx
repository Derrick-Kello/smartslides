/**
 * Applies the stored theme before first paint so the page never flashes the
 * wrong one. Runs blocking and inline on purpose; it is a few hundred bytes.
 */
const script = `(function(){try{var t=localStorage.getItem("smartslides-theme");var d=t==="dark"||(!t&&window.matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
