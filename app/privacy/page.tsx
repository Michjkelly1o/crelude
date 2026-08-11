import type { Metadata } from 'next';
import { LegalLayout } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Privacy Policy — Crelude',
  description: 'Learn how Crelude collects, uses, and protects your information.',
};

const sections = [
  {
    id: 'information-we-collect',
    heading: '1. Information We Collect',
    content: (
      <>
        <p>When you interact with Blueprint, we may collect the following types of information:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong className="font-semibold text-foreground">Account Information:</strong> Email address, name, and authentication credentials when you register for an account.</li>
          <li><strong className="font-semibold text-foreground">Usage Data:</strong> Information regarding how you navigate the platform, which features you use, and performance metrics.</li>
          <li><strong className="font-semibold text-foreground">Input Data:</strong> The text prompts, comfort level selections, and project goals you submit to generate blueprints.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'how-we-use-your-information',
    heading: '2. How We Use Your Information',
    content: (
      <>
        <p>We use the collected information to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Provide, maintain, and deliver the core functionality of the platform.</li>
          <li>Authenticate users and secure individual accounts.</li>
          <li>Analyze usage patterns to identify bugs, improve the user interface, and enhance platform performance.</li>
          <li>Communicate important account updates or changes to the service.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'data-processing-and-ai',
    heading: '3. Data Processing and Artificial Intelligence',
    content: (
      <>
        <p>
          Blueprint utilizes third-party Large Language Models (LLMs) to analyze your prompts and generate blueprints. The current default provider is DeepSeek, and the operator may additionally route specific generation steps through OpenAI or Anthropic. The active provider for any given request is determined by the operator&apos;s environment configuration.
        </p>
        <p>
          By submitting a prompt, you acknowledge that your input text is transmitted to whichever third-party provider is configured for the call site that handles your request, and is subject to that provider&apos;s own data-handling terms.
        </p>
        <p className="border-l-2 border-border pl-3">
          <strong className="font-medium text-foreground">Important Note on Prompts:</strong> Do not submit sensitive personal information, proprietary source code, or confidential trade secrets into the prompt input field. Blueprint is not responsible for the inadvertent exposure of sensitive data submitted voluntarily by the user.
        </p>
      </>
    ),
  },
  {
    id: 'data-sharing-and-third-parties',
    heading: '4. Data Sharing and Third Parties',
    content: (
      <>
        <p>We do not sell or rent your personal information to third parties. We may share necessary data only in the following circumstances:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>With trusted service providers (e.g., database hosts like Supabase, hosting providers, or analytics platforms) who assist in operating the platform.</li>
          <li>With third-party AI providers strictly for the purpose of generating your requested blueprints.</li>
          <li>When required by law or to respond to valid legal requests.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'cookies-and-tracking',
    heading: '5. Cookies and Tracking Technologies',
    content: (
      <>
        <p>Blueprint uses cookies and similar tracking technologies to ensure the platform functions correctly and to analyze user behavior.</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong className="font-semibold text-foreground">Essential Cookies:</strong> Required for core platform functionality, such as keeping you logged in.</li>
          <li><strong className="font-semibold text-foreground">Analytics Cookies:</strong> Used to understand how visitors interact with the site, helping us optimize the layout and features.</li>
        </ul>
        <p>You can instruct your browser to refuse all cookies or to indicate when a cookie is being sent; however, some portions of the platform may not function properly without them.</p>
      </>
    ),
  },
  {
    id: 'data-security',
    heading: '6. Data Security',
    content: (
      <p>
        We implement industry-standard security measures to protect your personal information and account data. However, no method of transmission over the internet or electronic storage is 100% secure. While we strive to use commercially acceptable means to protect your data, we cannot guarantee its absolute security.
      </p>
    ),
  },
  {
    id: 'changes-to-this-policy',
    heading: '7. Changes to This Privacy Policy',
    content: (
      <p>
        We may update our Privacy Policy from time to time. We will notify users of any significant changes by updating the &quot;Last Updated&quot; date at the top of this document. We advise you to review this page periodically for any changes.
      </p>
    ),
  },
  {
    id: 'contact-us',
    heading: '8. Contact Us',
    content: (
      <p>
        If you have any questions regarding this Privacy Policy or how your data is handled, please reach out to our support team at{' '}
        <a href="mailto:michjkellyux@gmail.com" className="font-medium text-foreground underline underline-offset-2 hover:text-muted-foreground transition-colors">
          michjkellyux@gmail.com
        </a>
        .
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalLayout
      title="Privacy Policy"
      lastUpdated="Last Updated: May 29, 2026"
      intro="At Blueprint, we take your privacy seriously. This Privacy Policy outlines how we collect, use, and protect your information when you use our application to generate technical architectures."
      sections={sections}
      contentId="privacy-content"
      icon="shield-check"
    />
  );
}
