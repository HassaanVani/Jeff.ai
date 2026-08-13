import type { Metadata } from "next";
import LegalDocument from "../components/LegalDocument";
import { LEGAL_CONTACT_EMAIL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy | JEFF",
  description: "How JEFF collects, uses, discloses, and protects information.",
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      summary="This policy explains what JEFF processes, why it is needed, where it goes, and the choices available to you."
    >
      <section>
        <h2>Scope</h2>
        <p>
          This Privacy Policy applies to the JEFF website, applications, and related services. It
          does not apply to third-party sites or services that have their own privacy policies.
        </p>
      </section>

      <section>
        <h2>Information we collect</h2>
        <h3>Account information</h3>
        <p>
          When you sign in with Google, we may receive your name, email address, profile image,
          Google account identifier, and authentication information. We assign an internal user ID.
        </p>
        <h3>Course materials and instructions</h3>
        <p>
          We process files, images, PDFs, extracted text, filenames, document roles, instructions,
          and preferences you submit to analyze source material and generate an exam. You control
          what you upload and should remove personal, confidential, or restricted information first.
        </p>
        <h3>Generated exams and study activity</h3>
        <p>
          We may store generated exams, solutions, blueprints, generation traces, saved titles,
          practice attempts, completion status, scores, topic mastery, and shared exam copies.
        </p>
        <h3>Feedback</h3>
        <p>
          If you submit feedback, we may collect ratings, overlap reports, comments, the associated
          exam identifier and title, your user ID, and submission time.
        </p>
        <h3>Purchases and account usage</h3>
        <p>
          We store generation balances, free-use counts, purchased-credit history, Stripe customer
          and transaction references, account role, and related timestamps. Stripe, not JEFF,
          directly processes full payment card details.
        </p>
        <h3>Technical information</h3>
        <p>
          JEFF and its infrastructure providers may process IP addresses, browser and device data,
          authentication events, request metadata, error information, and security or usage logs as
          necessary to operate, secure, and diagnose the service.
        </p>
      </section>

      <section>
        <h2>How we use information</h2>
        <ul>
          <li>Provide authentication, document analysis, exam generation, saving, sharing, practice, and grading features.</li>
          <li>Process payments, grant credits, maintain purchase records, and prevent duplicate fulfillment.</li>
          <li>Personalize study activity, preserve history, and improve output quality.</li>
          <li>Respond to support, privacy, safety, and legal requests.</li>
          <li>Detect fraud, abuse, security incidents, and violations of our terms.</li>
          <li>Monitor reliability, debug errors, enforce limits, and improve JEFF.</li>
          <li>Comply with law and protect the rights, safety, and integrity of users and the service.</li>
        </ul>
        <p>
          JEFF does not itself use your course materials or generated exams to train a proprietary
          foundation model. Third-party AI processing is described below.
        </p>
      </section>

      <section>
        <h2>AI processing</h2>
        <p>
          JEFF sends your uploaded materials, extracted text, instructions, and related context to
          the Google Gemini API to analyze materials and generate content. JEFF does not intentionally
          save the original uploaded files in its application database after the generation request.
        </p>
        <p>
          Google may retain prompts, files, responses, and technical metadata for limited periods for
          service delivery, abuse monitoring, security, and legal compliance under the applicable
          Gemini API terms and project settings. Google’s data use may differ between paid and unpaid
          service tiers. Do not submit sensitive personal information or material you are not
          authorized to send to an AI provider.
        </p>
      </section>

      <section>
        <h2>How we disclose information</h2>
        <p>We may disclose information in the following circumstances:</p>
        <ul>
          <li><strong>Google and Firebase:</strong> for authentication, hosting, database storage, application infrastructure, and Gemini AI processing.</li>
          <li><strong>Stripe:</strong> for checkout, payment processing, fraud prevention, and transaction administration.</li>
          <li><strong>People you share with:</strong> a shared exam may be viewed by anyone who receives its link.</li>
          <li><strong>Legal and safety:</strong> when reasonably necessary to comply with law, legal process, or protect rights, safety, and service integrity.</li>
          <li><strong>Business transfers:</strong> in connection with a financing, reorganization, merger, sale, or transfer, subject to appropriate protections.</li>
          <li><strong>With your direction:</strong> when you ask or authorize us to disclose information.</li>
        </ul>
        <p>
          JEFF does not sell personal information. JEFF does not share personal information for
          cross-context behavioral advertising and does not serve targeted advertising.
        </p>
      </section>

      <section>
        <h2>Storage and retention</h2>
        <p>
          Signed-in account data, generated exams, study history, feedback, shared exams, and credit
          records may be stored in Firebase. In local development or fallback modes, exam history and
          blind-grading drafts may be stored in your browser’s local storage.
        </p>
        <p>
          We retain information for as long as reasonably needed to provide JEFF, maintain transaction
          and security records, resolve disputes, enforce agreements, and comply with law. Saved exams
          remain until you delete them or request account deletion. A separately shared copy may remain
          accessible through its link until we delete it following a valid request. Payment processors
          and infrastructure providers apply their own retention requirements.
        </p>
        <p>
          When information is no longer needed, we take reasonable steps to delete or deidentify it.
          Residual copies may remain temporarily in backups, security records, or legally required files.
        </p>
      </section>

      <section>
        <h2>Security</h2>
        <p>
          We use administrative, technical, and organizational safeguards designed to protect
          information, including authenticated access and encrypted provider connections. No system
          is completely secure, and we cannot guarantee that unauthorized access, loss, or misuse
          will never occur. Protect your Google account and avoid uploading unnecessary sensitive data.
        </p>
      </section>

      <section>
        <h2>Your choices and privacy rights</h2>
        <p>
          You can delete individual saved exams through JEFF and control whether to create a public
          share link. You can sign out at any time. Depending on where you live, you may have rights to
          access, correct, delete, receive, or restrict certain processing of your personal information,
          and to appeal a denied privacy request.
        </p>
        <p>
          To request account data or deletion, email <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
          from the address associated with your account. We may verify your identity before fulfilling
          a request. We may retain information where permitted or required by law, including transaction,
          fraud-prevention, security, and legal records. Authorized agents may submit requests where law
          permits, subject to verification of their authority.
        </p>
      </section>

      <section>
        <h2>Cookies and similar technology</h2>
        <p>
          JEFF, Google authentication, Firebase, and Stripe may use cookies, local storage, tokens, or
          similar technology that is necessary to keep you signed in, preserve application state,
          prevent fraud, process checkout, and operate the service. JEFF does not currently use this
          technology for targeted advertising.
        </p>
        <p>
          Because we do not sell personal information or use cross-context behavioral advertising,
          browser “Do Not Track” and Global Privacy Control signals do not change JEFF’s current
          practices. If our practices change, we will update this policy and honor legally required signals.
        </p>
      </section>

      <section>
        <h2>Children</h2>
        <p>
          JEFF is not directed to children under 13, and they may not create an account or use the
          service. We do not knowingly collect personal information from children under 13. If you
          believe a child under 13 has provided information, contact us so we can investigate and delete it.
        </p>
      </section>

      <section>
        <h2>Schools and education records</h2>
        <p>
          A student or instructor should not upload education records or institution-controlled data
          unless authorized by the relevant school and applicable law. JEFF is not acting as a school
          official under FERPA or a similar educational privacy law unless a separate written agreement
          expressly says so. Schools should complete their own privacy, security, and vendor review
          before directing students to use JEFF.
        </p>
      </section>

      <section>
        <h2>International processing</h2>
        <p>
          JEFF and its providers may process information in the United States and other countries where
          they operate. Those countries may have different data-protection laws. Where required, we use
          recognized safeguards for international transfers.
        </p>
      </section>

      <section>
        <h2>Third-party privacy information</h2>
        <p>Additional information about major providers is available from:</p>
        <ul>
          <li><a href="https://policies.google.com/privacy">Google Privacy Policy</a></li>
          <li><a href="https://firebase.google.com/support/privacy/">Firebase privacy and security</a></li>
          <li><a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a></li>
          <li><a href="https://stripe.com/privacy">Stripe Privacy Policy</a></li>
        </ul>
      </section>

      <section>
        <h2>Changes to this policy</h2>
        <p>
          We may update this policy as JEFF, our providers, or legal requirements change. We will post
          the revised policy and update the effective date. If changes are material, we will provide
          additional notice when reasonably practicable.
        </p>
      </section>

      <section>
        <h2>Contact</h2>
        <p>
          For privacy questions, requests, or complaints, email <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>.
          Please include enough detail for us to identify your account and understand the request, but
          do not send passwords, payment card numbers, or unnecessary sensitive information.
        </p>
      </section>
    </LegalDocument>
  );
}
