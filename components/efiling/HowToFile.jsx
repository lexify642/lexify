"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Card } from "@/components/library/ui";
import { getPortal } from "@/lib/efiling/portals";

export default function HowToFile({ filing }) {
  const portal = getPortal(filing.portal);
  return (
    <div className="lx-split">
      <Card title="Filing with the Lexifyi Filing Assistant">
        <div className="ef-guide">
          <ol>
            <li>
              <b>Prepare here.</b> Finish <i>Filing details</i> and <i>Documents</i>, clear the checklist, then mark the filing <i>Ready to file</i>.
            </li>
            <li>
              <b>Open the portal yourself</b>
              {portal.origin ? (
                <>
                  {" "}
                  (
                  <a className="link" href={portal.origin} target="_blank" rel="noreferrer">
                    {portal.origin.replace(/^https?:\/\//, "")}
                  </a>
                  )
                </>
              ) : null}{" "}
              in Chrome or Edge and log in with your own credentials, CAPTCHA and OTP. The extension stays silent on the login page.
            </li>
            <li>
              <b>Open the side panel</b> (click the Lexifyi icon in the toolbar) and pick this matter — search by “{filing.matter?.caseNo}”.
            </li>
            <li>
              <b>On each form page</b>, click <i>Fill this page</i>. For party pages, choose which party to fill, click Fill, then click the portal&apos;s own
              Add/Save button, and move to the next party. Fields that already have a value are left alone unless you tick <i>Overwrite</i>.
            </li>
            <li>
              <b>On the upload page</b>, click <i>Attach</i> next to each document (or <i>Attach next</i>). The file is placed in the matching upload field —
              you click the portal&apos;s Upload button.
            </li>
            <li>
              <b>Check everything on the portal</b>, then personally complete OTPs, e-sign, court-fee payment and <i>Final Submit</i>. The extension never
              clicks these.
            </li>
            <li>
              <b>Answer “Did you submit?”</b> in the side panel: confirm the e-filing number it found on the acknowledgement page, and drop the acknowledgement PDF
              in. Both are saved to this matter.
            </li>
            <li>
              <b>Afterwards</b>, whenever anyone opens the portal&apos;s filing list with the extension, statuses (scrutiny, defective, deficit court fee,
              registered) sync to Lexifyi. Defects are cured here and re-attached through the same side panel. Once registered, enter the CNR in{" "}
              <i>Tracking</i> and case tracking takes over.
            </li>
          </ol>
        </div>
      </Card>
      <div className="lx-grid" style={{ gap: 16 }}>
        <Card>
          <div className="ef-banner">
            <ShieldCheck size={20} style={{ color: "#047857" }} />
            <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
              <b>What Lexifyi never does</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                <li>See, store or send your portal password, CAPTCHA or OTPs</li>
                <li>Read cookies or your portal session</li>
                <li>Click Submit, Final Submit, Pay, e-Sign, Verify or Login</li>
                <li>Keep Aadhaar numbers</li>
              </ul>
            </div>
          </div>
        </Card>
        <Card title="Extension not set up?">
          <p className="lx-muted" style={{ margin: "0 0 10px", fontSize: 13 }}>
            Install it once per browser and pair it with your Lexifyi account.
          </p>
          <Link className="lx-btn ghost sm" href="/efiling?tab=extension">
            Extension setup
          </Link>
        </Card>
      </div>
    </div>
  );
}
