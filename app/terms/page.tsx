import type { Metadata } from "next";
import LegalDocument from "../components/LegalDocument";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of Service | JEFF",
  description: "The terms that govern access to and use of JEFF.",
};

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms of Service"
      summary="These terms explain the rules for using JEFF, including account responsibilities, AI-generated material, purchases, and acceptable use."
    >
      <section>
        <h2>Agreement to these terms</h2>
        <p>
          These Terms of Service form a binding agreement between you and JEFF, referred to as
          “JEFF,” “we,” “us,” or “our,” concerning your access to and use of the JEFF website,
          applications, and related services. By accessing or using JEFF, you agree to these terms
          and our <a href="/privacy">Privacy Policy</a>. If you do not agree, do not use the service.
        </p>
      </section>

      <section>
        <h2>Eligibility and accounts</h2>
        <p>
          You must be at least 13 years old to use JEFF. If you are under the age of legal majority
          where you live, you may use JEFF only with permission from a parent or legal guardian.
          You represent that you are legally able to enter into these terms.
        </p>
        <p>
          You may need a Google account to sign in. You are responsible for the accuracy of your
          account information, maintaining the security of your account, and all activity under it.
          Notify us promptly if you believe your account has been compromised.
        </p>
      </section>

      <section>
        <h2>The service</h2>
        <p>
          JEFF analyzes course materials and user instructions to generate practice exams,
          solutions, study feedback, and related educational content. Features may include saving,
          printing, sharing, taking, and grading generated exams.
        </p>
        <p>
          JEFF uses artificial intelligence. Outputs may be incomplete, inaccurate, or unsuitable
          for a particular course. You must review outputs before relying on them. JEFF does not
          guarantee grades, exam performance, similarity to an actual exam, or acceptance by an
          instructor or institution.
        </p>
      </section>

      <section>
        <h2>Your materials and permissions</h2>
        <p>
          You retain any rights you hold in notes, exams, images, instructions, answers, and other
          material you submit to JEFF. You grant JEFF a limited, worldwide, nonexclusive license to
          host, copy, transmit, process, modify, and display that material only as reasonably needed
          to provide, secure, and support the service or comply with law.
        </p>
        <p>
          You represent that you have all rights and permissions needed to submit your materials and
          authorize this processing. Do not upload confidential records, restricted exam materials,
          personal information about another person, or copyrighted content when you lack permission
          to do so.
        </p>
      </section>

      <section>
        <h2>Academic integrity</h2>
        <p>
          JEFF is a study tool, not a way to evade academic rules. You are responsible for following
          the policies of your school, course, instructor, employer, and testing organization. You
          may not use JEFF to obtain, reconstruct, distribute, or answer a live, confidential, or
          unauthorized assessment.
        </p>
      </section>

      <section>
        <h2>Acceptable use</h2>
        <p>You may not use JEFF to:</p>
        <ul>
          <li>Break any law, regulation, contractual duty, or third-party right.</li>
          <li>Upload malware or attempt to bypass security, quotas, access controls, or rate limits.</li>
          <li>Probe, scrape, reverse engineer, overload, or disrupt the service.</li>
          <li>Misrepresent AI-generated content as official material from an instructor or school.</li>
          <li>Generate or distribute unlawful, abusive, deceptive, or harmful content.</li>
          <li>Resell, transfer, or commercially exploit access or generation credits without our written permission.</li>
        </ul>
      </section>

      <section>
        <h2>Purchases, credits, and refunds</h2>
        <p>
          JEFF may provide free generations and offer additional generation credits through one-time
          purchases. Current prices and pack sizes are shown before checkout. Credits have no cash
          value, are nontransferable, and do not expire while the service remains available.
        </p>
        <p>
          A credit is consumed when JEFF successfully creates an exam. If a generation fails before
          an exam is created, JEFF will attempt to restore the applicable free use or paid credit.
          Restoring a credit is not a monetary refund.
        </p>
        <p>
          Payments are processed by Stripe. Except where required by law, completed credit purchases
          are final and nonrefundable. Taxes may apply. We may correct pricing or credit errors and
          may refuse or reverse transactions involving fraud, abuse, or an obvious mistake.
        </p>
      </section>

      <section>
        <h2>Generated content and ownership</h2>
        <p>
          JEFF and its licensors retain all rights in the service, software, branding, design, and
          underlying systems. Subject to these terms and applicable law, you may use the generated
          exams and solutions JEFF provides to you for personal educational purposes.
        </p>
        <p>
          AI outputs may not be unique, and other users may receive similar material. We do not
          represent that an output is copyrightable, original, or free of third-party rights.
        </p>
      </section>

      <section>
        <h2>Sharing</h2>
        <p>
          When you create a share link, anyone with that link may be able to view the shared exam.
          Do not share a link containing material you are not authorized to disclose. You are
          responsible for recipients and for distributing links appropriately. To request deletion
          of a shared copy, contact us at the address below.
        </p>
      </section>

      <section>
        <h2>Third-party services</h2>
        <p>
          JEFF depends on third-party services, including Google authentication, Firebase, the
          Gemini API, and Stripe. Their services and separate terms may apply to their processing.
          We are not responsible for third-party products or services outside our control.
        </p>
      </section>

      <section>
        <h2>Privacy</h2>
        <p>
          Our <a href="/privacy">Privacy Policy</a> explains how we collect, use, disclose, and retain
          information. By using JEFF, you acknowledge those practices.
        </p>
      </section>

      <section>
        <h2>Service changes and termination</h2>
        <p>
          We may update, suspend, or discontinue features to maintain security, comply with law, or
          improve the service. We may suspend or terminate access if you violate these terms, create
          risk for JEFF or others, or misuse the service. You may stop using JEFF at any time.
        </p>
        <p>
          If JEFF permanently discontinues paid generation functionality, we will provide any remedy
          required by applicable law. Sections that by their nature should survive termination will
          remain in effect, including ownership, disclaimers, limitations, and dispute provisions.
        </p>
      </section>

      <section>
        <h2>Disclaimers</h2>
        <p>
          To the fullest extent permitted by law, JEFF is provided “as is” and “as available.” We
          disclaim all warranties, express or implied, including merchantability, fitness for a
          particular purpose, title, noninfringement, accuracy, and uninterrupted availability. Some
          jurisdictions do not allow certain disclaimers, so parts of this section may not apply to you.
        </p>
      </section>

      <section>
        <h2>Limitation of liability</h2>
        <p>
          To the fullest extent permitted by law, JEFF and its operator, affiliates, and service
          providers will not be liable for indirect, incidental, special, consequential, exemplary,
          or punitive damages, or for lost data, profits, opportunities, grades, or goodwill.
        </p>
        <p>
          Our total liability for all claims relating to the service will not exceed the greater of
          the amount you paid JEFF during the six months before the event giving rise to the claim or
          50 US dollars. This limit does not apply where liability cannot lawfully be limited.
        </p>
      </section>

      <section>
        <h2>Indemnity</h2>
        <p>
          To the extent permitted by law, you will defend, indemnify, and hold harmless JEFF and its
          operator from claims, losses, and expenses arising from your materials, your unlawful or
          unauthorized use of the service, or your violation of these terms or another person’s rights.
        </p>
      </section>

      <section>
        <h2>Disputes and applicable law</h2>
        <p>
          Before filing a formal claim, you agree to contact us and attempt to resolve the dispute
          informally for at least 30 days. These terms are governed by the laws applicable where
          JEFF’s operator is established, without regard to conflict-of-law principles. Claims must
          be brought in a court with lawful jurisdiction over the parties and dispute. Mandatory
          consumer protections in your place of residence remain unaffected.
        </p>
      </section>

      <section>
        <h2>General terms</h2>
        <p>
          These terms and the Privacy Policy are the entire agreement concerning JEFF. If a provision
          is unenforceable, the remaining provisions stay effective. Our failure to enforce a term is
          not a waiver. You may not assign these terms without our consent. We may assign them as part
          of a reorganization, financing, merger, sale, or transfer of the service.
        </p>
      </section>

      <section>
        <h2>Changes and contact</h2>
        <p>
          We may update these terms. We will post the revised version and update its effective date.
          If a change is material, we will provide additional notice when reasonably practicable.
          Continued use after the revised terms take effect means you accept them.
        </p>
        <p className="legal-contact">
          Questions or legal notices may be sent to <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
        </p>
      </section>
    </LegalDocument>
  );
}
