import { siteContent } from "../content/siteContent";
import { Murmuration } from "./Murmuration";

export function PageContent() {
  return <main id="sky">
    <header>
      <div className="brand"><span>{siteContent.name}</span><small>AI &amp; Automation System Architect</small></div>
      <a className="contact" href={`mailto:${siteContent.email}`}>Get in touch
        <svg width="17" height="17" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 17 17 3M4 3h13v13" fill="none" stroke="currentColor" strokeWidth="1.6"/>
        </svg>
      </a>
    </header>
    <Murmuration />
    <h1>{siteContent.headline} <span>{siteContent.secondLine}</span></h1>
  </main>;
}
