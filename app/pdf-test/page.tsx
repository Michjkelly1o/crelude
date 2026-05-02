'use client';

import React from 'react';
import dynamic from 'next/dynamic';
import { BlueprintPDF } from '@/components/BlueprintPDF'; // Adjust path

// Safely import the viewer only on the client side
const PDFViewer = dynamic(
  () => import('@react-pdf/renderer').then((mod) => mod.PDFViewer),
  { ssr: false, loading: () => <p className="p-8 text-muted-foreground">Loading PDF Engine...</p> }
);

export default function PDFPreviewPage() {
 // 📍 PUT THE MOCK DATA HERE! 📍
  // This fakes a database response so you can design the PDF without hitting the AI API.
  const mockBlueprint = {
    title: "Freelancer Expense Tracker",
    // 4/17/2026, 11:41:31 PM
    created_at: new Date("2026-04-17T23:41:31Z").toISOString(),
    comfort_level: "scripter",
    primary_goal: "personal",
    
    // Ensure this matches exactly how your normalizeHeroMetrics function expects it
    hero_metrics: {
      complexity: { label: "Complexity", value: "Medium", level: "medium" },
      total_mvp_cost: { label: "Total MVP Cost", value: "~$70", band: 2 },
      blind_spots: { label: "Blind spots", value: "3", count: 3 }
    },
    
    text_result: `## Executive Blueprint

This architecture outlines a streamlined expense tracking application tailored for freelancers. Users can upload receipt photos, which are processed using AI to extract relevant financial data such as amounts and vendors. The application categorizes expenses for tax purposes and provides a dashboard that displays monthly totals and enables easy export for accountants. By leveraging serverless technologies and AI services, this solution minimizes overhead while ensuring efficient data handling and retrieval.

## Financial Forecast

### Development
**Overview:** ~$70 total MVP build cost, focusing on initial service integration and testing.

* **Vercel:** $0 - $20/mo — Free tier for hosting the frontend application and API routes.
* **Supabase:** $0 - $25/mo — Free tier provides database storage and user authentication.
* **OpenAI API:** ~$25 — Estimated budget for image analysis and data extraction from receipts (assuming ~100 receipts processed).
* **Developer Labor:** ~$25 — Estimated cost for initial setup and connecting services.

**Total Development Cost:** ~$70

### Running
**Overview:** ~$30/mo at low usage, primarily driven by API requests and database storage.

* **Vercel:** $0 - $20/mo — Free tier covers hosting during early usage.
* **Supabase:** $0 - $25/mo — Free tier limits at 500MB; higher tiers may be needed as data grows.
* **OpenAI API:** ~$10/mo — Estimated cost for processing approximately 1,000 receipt images.
* **Buffer for Overages:** ~$10 — Reserve for unexpected API usage spikes.

**Total Monthly Running Cost:** ~$30 at low volume.

### Maintenance
**Overview:** Ongoing operational costs are low and focused on monitoring service integrations.

* **API Error Monitoring:** ~$10/mo — Time spent reviewing errors from OpenAI processing requests.
* **Database Maintenance:** ~$15/mo — Routine checks and optimizations on Supabase performance.
* **Feature Updates:** ~$10/mo — Minor adjustments based on user feedback and additional categories.

**Total Monthly Maintenance Cost:** ~$35

**Cost Breakdown:** The primary cost driver will be the OpenAI API, particularly as receipt processing volume increases. Supabase will accommodate initial storage needs, but costs will rise as more receipts are uploaded and analyzed. A suggestion is to limit receipt uploads to control API costs effectively.

## The Recommended Stack

### **Frontend & API:** Next.js (App Router)
  * **Website:** https://nextjs.org
  * **Why:** Provides a seamless way to build both the user interface and serverless API functions for handling receipts and data.
  * **Tier:** Free Tier on Vercel.
### **Auth, DB, & Storage:** Supabase
  * **Website:** https://supabase.com
  * **Why:** Offers a built-in database, storage solutions for receipts, and user authentication without complex setup.
  * **Tier:** Generous Free Tier.
### **AI Engine:** OpenAI API
  * **Website:** https://openai.com
  * **Why:** Utilizes advanced models to extract text and data from uploaded images efficiently.
  * **Tier:** Pay-as-you-go.

## Execution Steps

### Phase 1: Ingestion & Triggers
* Set up a Next.js project with Supabase authentication for user sign-in and account management. Create a receipt upload form that allows users to select images from their device.
* Integrate Supabase Storage for users to upload receipt images securely. Store the image URLs in a PostgreSQL table linked to the user's account.

### Phase 2: Processing & Logic
* When a receipt is uploaded, trigger an API route in Next.js that sends the image to the OpenAI API. Use the image-to-text model to extract relevant data (amount, vendor).
* Parse the response from OpenAI to categorize the expense based on user-defined categories and save the extracted data in the Supabase database under the user's records.

### Phase 3: Storage & Delivery
* Build a dashboard within the Next.js app that retrieves and displays monthly totals from the Supabase database, categorized for easy viewing.
* Implement an export feature that allows users to download their categorized expenses in a CSV format for their accountant.

## Technical Blind Spots

* **Image Quality Variability:** Ensure that users are aware that poorly taken images may lead to inaccurate data extraction. Implement a preview feature before submission to encourage better quality.
* **API Limitations:** OpenAI may have rate limits or payload restrictions that could impact the volume of receipt processing. Monitor API usage and consider implementing batching if necessary.
* **Data Security:** Handling financial data requires stringent security practices. Ensure that Supabase is configured for secure access with proper authentication measures.

## Estimated Time-to-MVP

> **Estimated Build Time:** 2 to 3 Weeks

### Sprint 1: Setup & Uploads (Week 1)
* Initialize Next.js with Supabase for user authentication and database schema. Build the receipt upload UI with image handling.
### Sprint 2: API Integration (Week 2)
* Implement the Next.js API route to process images using the OpenAI API and store the results in Supabase. Test the receipt processing and data categorization logic.
### Sprint 3: Dashboard & Exports (Week 3)
* Create the dashboard to display monthly totals and implement the CSV export feature for financial reporting.

## Docs & Learning Path

* [Next.js Documentation](https://nextjs.org) - Essential for understanding API routes and deployment.
* [Supabase Documentation](https://supabase.com) - Important for setting up storage and database interactions.
* [OpenAI API Documentation](https://platform.openai.com) - Guides for effectively using the image processing capabilities.`
  };

  return (
    <div className="flex flex-col w-screen h-screen bg-gray-900">
      <div className="p-4 bg-gray-800 text-white font-semibold flex justify-between items-center">
        <span>PDF Live Design Mode</span>
        <span className="text-xs text-emerald-400 bg-emerald-400/10 px-2 py-1 rounded-full border border-emerald-400/20">Hot Reloading Active</span>
      </div>
      
      {/* The Viewer automatically renders the PDF as an iframe */}
      <PDFViewer className="flex-1 w-full border-none">
        <BlueprintPDF blueprint={mockBlueprint} />
      </PDFViewer>
    </div>
  );
}