# Document Processing Workflow Design

## Overview
When users upload PDFs (Invoice, PO, Receipt, etc.), the system automatically classifies, extracts, and processes them with minimal user intervention.

## Workflow Options

### Option 1: Fully Automatic (Recommended for MVP)
**Flow**: Upload → Auto-Classify → Auto-Extract → Show Results → Review/Approve → Export/Sync

```
1. User uploads PDF
   ↓
2. System automatically:
   - Classifies document type (Invoice/PO/Receipt)
   - Extracts structured data
   - Validates extracted fields
   ↓
3. User sees results:
   - Extracted data with confidence scores
   - PDF viewer side-by-side
   - Validation errors/warnings
   ↓
4. User can:
   - Review and edit extracted data
   - Approve if correct
   - Reject and re-extract if wrong
   ↓
5. Approved documents:
   - Export to CSV/Excel
   - Sync to ERP/CRM (if configured)
```

### Option 2: Semi-Automatic (More Control)
**Flow**: Upload → Auto-Classify → User Confirms → Extract → Review → Approve → Export/Sync

```
1. User uploads PDF
   ↓
2. System suggests document type
   ↓
3. User confirms or changes type
   ↓
4. System extracts data
   ↓
5. User reviews and approves
   ↓
6. Export/Sync
```

### Option 3: Manual Selection (Maximum Control)
**Flow**: Upload → User Selects Type → Extract → Review → Approve → Export/Sync

```
1. User uploads PDF
   ↓
2. User selects document type from dropdown
   ↓
3. System extracts data
   ↓
4. User reviews and approves
   ↓
5. Export/Sync
```

## Recommended: Option 1 (Fully Automatic)

### Why?
- **Faster**: No manual steps
- **Better UX**: Users just upload and review
- **Scalable**: Works for batch uploads
- **Smart**: AI handles classification automatically

### User Experience Flow

#### Step 1: Upload
```
User drags & drops PDF or clicks "Upload PDF"
↓
PDF uploads to Supabase Storage
↓
System shows: "Processing document..."
```

#### Step 2: Automatic Processing (Background)
```
System automatically:
1. Classifies document type using AI
   - Analyzes first page/chunk
   - Determines: Invoice, PO, Receipt, etc.
   
2. Extracts structured data using AI
   - Uses document type-specific extraction
   - Extracts all relevant fields
   - Calculates confidence scores
   
3. Validates extracted data
   - Checks required fields
   - Validates formats (dates, numbers)
   - Runs business rules
```

#### Step 3: Show Results
```
User sees:
┌─────────────────────────────────────────┐
│ Document: invoice_2024_001.pdf          │
│ Type: Invoice ✓ (Auto-detected)         │
│ Status: Extracted                        │
└─────────────────────────────────────────┘

┌─────────────────┬──────────────────────┐
│ PDF Viewer      │ Extracted Data       │
│                 │                      │
│ [PDF Display]   │ Invoice Number:      │
│                 │ INV-2024-001 ✓ 95%   │
│                 │                      │
│                 │ Date:                │
│                 │ 2024-01-15 ✓ 98%    │
│                 │                      │
│                 │ Vendor:              │
│                 │ ABC Corp ✓ 92%      │
│                 │                      │
│                 │ Total:               │
│                 │ $1,234.56 ✓ 99%     │
│                 │                      │
│                 │ Line Items:          │
│                 │ [Table with items]  │
│                 │                      │
│                 │ [Edit] [Approve]    │
└─────────────────┴──────────────────────┘
```

#### Step 4: Review & Edit
```
User can:
- Click on any field to edit
- See validation errors highlighted
- View PDF with extracted fields highlighted
- Approve or reject extraction
```

#### Step 5: Export/Sync
```
Once approved:
- Export to CSV/Excel
- Sync to ERP/CRM (if configured)
- Mark as "Processed"
```

## Implementation Details

### 1. Document Classification API
```typescript
// POST /api/documents/classify
async function classifyDocument(pdfId: string) {
  // Get PDF text (first page or first chunk)
  const text = await getPdfText(pdfId, { pages: [1] });
  
  // Use AI to classify
  const prompt = `Classify this document. Return only the type:
  - Invoice
  - Purchase Order
  - Receipt
  - Delivery Note
  - Credit Note
  - Contract
  - Other
  
  Document text:
  ${text}
  
  Return JSON: { "type": "...", "confidence": 0.95 }`;
  
  const response = await gemini.generateContent(prompt);
  return JSON.parse(response.text);
}
```

### 2. Data Extraction API
```typescript
// POST /api/documents/extract
async function extractData(pdfId: string, documentType: string) {
  // Get full PDF text
  const text = await getPdfText(pdfId);
  
  // Use document type-specific extraction template
  const extractionSchema = getExtractionSchema(documentType);
  
  // Use AI with structured output
  const prompt = `Extract data from this ${documentType}.
  
  Extract the following fields:
  ${JSON.stringify(extractionSchema, null, 2)}
  
  Document text:
  ${text}
  
  Return JSON matching the schema exactly.`;
  
  const response = await gemini.generateContent(prompt);
  const extractedData = JSON.parse(response.text);
  
  // Calculate confidence scores
  const confidence = calculateConfidence(extractedData);
  
  return {
    data: extractedData,
    confidence,
    documentType,
  };
}
```

### 3. Extraction Schemas by Document Type

#### Invoice Schema
```json
{
  "invoiceNumber": "string",
  "date": "date",
  "dueDate": "date",
  "vendor": {
    "name": "string",
    "address": "string",
    "taxId": "string"
  },
  "customer": {
    "name": "string",
    "address": "string"
  },
  "lineItems": [
    {
      "description": "string",
      "quantity": "number",
      "unitPrice": "number",
      "total": "number",
      "tax": "number"
    }
  ],
  "subtotal": "number",
  "tax": "number",
  "total": "number",
  "currency": "string"
}
```

#### Purchase Order Schema
```json
{
  "poNumber": "string",
  "date": "date",
  "supplier": {
    "name": "string",
    "address": "string"
  },
  "lineItems": [
    {
      "itemCode": "string",
      "description": "string",
      "quantity": "number",
      "unitPrice": "number",
      "total": "number"
    }
  ],
  "total": "number",
  "currency": "string"
}
```

### 4. UI Components Needed

#### Upload Component (Enhanced)
```typescript
// src/components/documents/PDFUpload.tsx
- Drag & drop area
- File selection
- Progress indicator
- "Processing..." state
- Auto-redirect to extraction results
```

#### Extraction Results View
```typescript
// src/components/documents/ExtractionResults.tsx
- Side-by-side PDF viewer and extracted data
- Field-by-field display with confidence scores
- Edit capability
- Validation errors display
- Approve/Reject buttons
```

#### Document Type Badge
```typescript
// src/components/documents/DocumentTypeBadge.tsx
- Shows document type
- Editable (if user wants to change)
- Color-coded by type
```

## User Interface Mockup

### Upload Page
```
┌─────────────────────────────────────────────┐
│ Upload Documents                             │
├─────────────────────────────────────────────┤
│                                              │
│     ┌─────────────────────────┐            │
│     │                         │            │
│     │   Drag & Drop PDFs      │            │
│     │   or click to browse    │            │
│     │                         │            │
│     └─────────────────────────┘            │
│                                              │
│   Supports: Invoice, PO, Receipt, etc.      │
│                                              │
└─────────────────────────────────────────────┘
```

### Processing State
```
┌─────────────────────────────────────────────┐
│ Processing: invoice_2024_001.pdf            │
├─────────────────────────────────────────────┤
│                                              │
│   [████████████░░░░░░░░] 60%               │
│                                              │
│   ✓ Uploaded                                 │
│   ✓ Classifying document...                  │
│   ⏳ Extracting data...                      │
│   ⏳ Validating...                           │
│                                              │
└─────────────────────────────────────────────┘
```

### Results Page
```
┌─────────────────────────────────────────────────────────────┐
│ invoice_2024_001.pdf                    [Edit Type] [Export]│
│ Type: Invoice ✓ Auto-detected                               │
├──────────────────────┬──────────────────────────────────────┤
│                      │                                      │
│   PDF Viewer         │   Extracted Data                     │
│                      │                                      │
│   [PDF Display]      │   Invoice Number                     │
│                      │   INV-2024-001 ✓ 95%                 │
│   [Page 1 of 2]      │   [Edit]                             │
│                      │                                      │
│   [Zoom Controls]    │   Date                               │
│                      │   2024-01-15 ✓ 98%                  │
│                      │   [Edit]                             │
│                      │                                      │
│                      │   Vendor                             │
│                      │   ABC Corporation ✓ 92%              │
│                      │   [Edit]                             │
│                      │                                      │
│                      │   Line Items                         │
│                      │   ┌────────────────────────────┐   │
│                      │   │ Item | Qty | Price | Total │   │
│                      │   ├────────────────────────────┤   │
│                      │   │ Widget | 10 | $5.00 | $50 │   │
│                      │   └────────────────────────────┘   │
│                      │                                      │
│                      │   Total: $1,234.56 ✓ 99%           │
│                      │                                      │
│                      │   [Approve] [Reject] [Export]       │
└──────────────────────┴──────────────────────────────────────┘
```

## Batch Processing

### Multiple Document Upload
```
1. User uploads multiple PDFs at once
2. System processes each in parallel
3. Shows progress for each document
4. User can review all at once or individually
5. Batch approve/export
```

## API Endpoints

### 1. Upload & Auto-Process
```typescript
POST /api/documents/upload-and-process
{
  file: File,
  autoExtract: true  // Default: true
}

Response:
{
  documentId: string,
  status: "processing" | "completed" | "error",
  documentType?: string,
  extractedData?: object,
  confidence?: number
}
```

### 2. Get Extraction Results
```typescript
GET /api/documents/:id/extraction

Response:
{
  documentId: string,
  documentType: string,
  extractedData: object,
  confidence: number,
  validationErrors: array,
  status: "pending" | "reviewed" | "approved" | "synced"
}
```

### 3. Update Extracted Data
```typescript
PUT /api/documents/:id/extraction
{
  extractedData: object,
  fieldEdits: {
    "invoiceNumber": "INV-2024-001",
    "date": "2024-01-15"
  }
}
```

### 4. Approve Extraction
```typescript
POST /api/documents/:id/approve
{
  autoSync: true  // Auto-sync to ERP/CRM if configured
}
```

## Error Handling

### Low Confidence Extraction
```
If confidence < 70%:
- Highlight fields in yellow
- Show warning: "Low confidence - please review"
- Suggest manual review
```

### Missing Required Fields
```
If required fields missing:
- Show validation errors
- Highlight missing fields in red
- Prevent approval until fixed
```

### Extraction Failure
```
If extraction fails:
- Show error message
- Allow manual data entry
- Option to retry extraction
```

## Next Steps

1. **Implement Document Classification**
   - Add classification API endpoint
   - Use AI to detect document type
   - Store type in database

2. **Implement Data Extraction**
   - Create extraction schemas per document type
   - Build extraction API with structured output
   - Calculate confidence scores

3. **Build UI Components**
   - Enhanced upload component
   - Extraction results view
   - Side-by-side PDF and data viewer

4. **Add Validation**
   - Field validation rules
   - Business rule validation
   - Error display

5. **Add Review/Approve Flow**
   - Edit extracted data
   - Approve/reject actions
   - Status tracking

