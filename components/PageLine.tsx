// The moving red line under a page's dark header. Put it last inside a `relative` header.
// Pages without a dark header get the line under the menu instead (see .cm-nav-line in globals.css).
export default function PageLine() {
  return <div className="cm-stripe cm-page-line absolute inset-x-0 bottom-0 z-10 h-1" aria-hidden="true" />;
}
