import { PrismaClient, Prisma } from '../src/generated/prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { PrismaPg } from '@prisma/adapter-pg';

const pool = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter: pool });

/**
 * SEED FOR SERVICES 11 & 12
 * 
 * Service 11: Cancellation of Assessment Record
 * Service 12: Consolidation and/or Segregation of Real Property
 * 
 * Both are Tax Declaration services (free, no payment), require field inspection.
 * Seeds realistic request workflows at different status stages for E2E testing.
 */

// ============================================================================
// HELPERS
// ============================================================================

function generateTrackingNumber(serviceId: number): string {
  const timestamp = Date.now().toString().slice(-6);
  const random = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `TD-${serviceId}-${timestamp}-${random}`;
}

async function seedRolesAndPersonnel() {
  console.log('🧑‍💼 Seeding roles and personnel...');

  const appraiserRole = await prisma.role.upsert({
    where: { id: 2 },
    update: {},
    create: {
      id: 2,
      title: 'Appraiser',
      permissionsJson: {
        canAssignToSelf: true,
        canViewFAAS: true,
        canApproveReassessment: true,
      },
    },
  });

  const assessorRole = await prisma.role.upsert({
    where: { id: 3 },
    update: {},
    create: {
      id: 3,
      title: 'City Assessor',
      permissionsJson: {
        canApproveDocuments: true,
        canSignDocuments: true,
        canAssignAppraiser: true,
      },
    },
  });

  const staffRole = await prisma.role.upsert({
    where: { id: 4 },
    update: {},
    create: {
      id: 4,
      title: 'Administrative Staff',
      permissionsJson: {
        canEncodeTD: true,
        canGenerateRoutingSlip: true,
      },
    },
  });

  // Create appraiser personnel (with user account for login)
  const appraiserUserAccount = await prisma.userAccount.upsert({
    where: { identifier: 'appraiser.santos@casad.gov.ph' },
    update: {},
    create: {
      identifier: 'appraiser.santos@casad.gov.ph',
      passwordHash: '$2b$10$mocked_hash_appraiser', // In real app, hash properly
      userType: 'PERSONNEL',
      isActive: true,
    },
  });

  const appraiserPersonnel = await prisma.personnel.upsert({
    where: { userAccountId: appraiserUserAccount.id },
    update: {},
    create: {
      userAccountId: appraiserUserAccount.id,
      roleId: appraiserRole.id,
      firstName: 'Maria',
      lastName: 'Santos',
    },
  });

  // Create assessor personnel (with user account)
  const assessorUserAccount = await prisma.userAccount.upsert({
    where: { identifier: 'assessor.reyes@casad.gov.ph' },
    update: {},
    create: {
      identifier: 'assessor.reyes@casad.gov.ph',
      passwordHash: '$2b$10$mocked_hash_assessor',
      userType: 'PERSONNEL',
      isActive: true,
    },
  });

  const assessorPersonnel = await prisma.personnel.upsert({
    where: { userAccountId: assessorUserAccount.id },
    update: {},
    create: {
      userAccountId: assessorUserAccount.id,
      roleId: assessorRole.id,
      firstName: 'Juan',
      lastName: 'Reyes',
    },
  });

  // Create staff personnel (without user account initially)
  const staffPersonnel = await prisma.personnel.upsert({
    where: { id: 10 },
    update: {},
    create: {
      id: 10,
      roleId: staffRole.id,
      firstName: 'Ana',
      lastName: 'Torres',
      userAccountId: null,
    },
  });

  console.log('✅ Roles and personnel seeded');
  return { appraiserPersonnel, assessorPersonnel, staffPersonnel, appraiserUserAccount };
}

async function seedPropertyOwnersAndProperties() {
  console.log('🏘️  Seeding property owners and properties...');

  // Owner 1: Individual for Service 11 (cancellation)
  const owner1 = await prisma.propertyOwner.upsert({
    where: { id: 101 },
    update: {},
    create: {
      id: 101,
      ownerType: 'INDIVIDUAL',
      firstName: 'Ramon',
      lastName: 'Villanueva',
      middleName: 'Cruz',
      tin: '123-456-789-000',
      contactNumber: '+63917123456',
      email: 'ramon.villanueva@email.com',
      address: '123 Mabini Street, Quezon City',
    },
  });

  // Owner 2: Corporation for Service 12 (consolidation)
  const owner2 = await prisma.propertyOwner.upsert({
    where: { id: 102 },
    update: {},
    create: {
      id: 102,
      ownerType: 'CORPORATION',
      companyName: 'Sunrise Properties Corporation',
      tin: '987-654-321-000',
      contactNumber: '+63922987654',
      email: 'legal@sunriseprops.com.ph',
      address: '456 Makati Avenue, Makati',
    },
  });

  // Property 1: Lot in Barangay North Fairview for Service 11
  const property1 = await prisma.property.upsert({
    where: { id: 201 },
    update: {},
    create: {
      id: 201,
      ownerId: owner1.id,
      barangay: 'North Fairview',
      parcelNumber: 'CLCT-NF-2024-001',
      propertyType: 'Residential',
      lotAreaSqm: new Prisma.Decimal('250.50'),
    },
  });

  // Property 2: Consolidation of lots for Service 12
  const property2a = await prisma.property.upsert({
    where: { id: 202 },
    update: {},
    create: {
      id: 202,
      ownerId: owner2.id,
      barangay: 'Barangay Aguho',
      parcelNumber: 'CONS-AG-2024-001',
      propertyType: 'Commercial',
      lotAreaSqm: new Prisma.Decimal('500.00'),
    },
  });

  const property2b = await prisma.property.upsert({
    where: { id: 203 },
    update: {},
    create: {
      id: 203,
      ownerId: owner2.id,
      barangay: 'Barangay Aguho',
      parcelNumber: 'CONS-AG-2024-002',
      propertyType: 'Commercial',
      lotAreaSqm: new Prisma.Decimal('450.00'),
    },
  });

  console.log('✅ Property owners and properties seeded');
  return { owner1, owner2, property1, property2a, property2b };
}

async function seedServiceTypes() {
  console.log('🏢 Seeding service types...');

  const service11 = await prisma.serviceType.upsert({
    where: { id: 11 },
    update: {},
    create: {
      id: 11,
      name: 'Cancellation of Assessment Record',
      category: 'TAX_DECLARATION',
      requiresFieldInspection: false, // No field inspection for cancellation
      baseProcessingTimeMinutes: 3 * 24 * 60, // 3 days
      requirementsJson: [
        'Request Letter',
        'Proof of Cancellation Basis',
        'Supporting Documents',
      ],
    },
  });

  const service12 = await prisma.serviceType.upsert({
    where: { id: 12 },
    update: {},
    create: {
      id: 12,
      name: 'Consolidation and/or Segregation of Real Property',
      category: 'TAX_DECLARATION',
      requiresFieldInspection: true, // Requires field appraisal
      baseProcessingTimeMinutes: 5 * 24 * 60, // 5 days
      requirementsJson: [
        'Request Letter for Consolidation/Segregation',
        'Original or Certified True Copy of Transfer Documents',
        'Tax Declaration of Affected Properties',
        'Proof of Authority to Inspect',
      ],
    },
  });

  console.log('✅ Service types seeded');
  return { service11, service12 };
}

async function seedService11Requests(
  owner: any,
  property: any,
  serviceType: any,
  appraiserPersonnel: any,
  appraiserUserAccount: any,
  assessorPersonnel: any,
  staffPersonnel: any,
) {
  console.log('📋 Seeding Service 11 requests...');

  // Requestor for Service 11 (owner filing himself)
  const requestor11 = await prisma.requestor.create({
    data: {
      firstName: owner.firstName,
      lastName: owner.lastName,
      contactNumber: owner.contactNumber,
      email: owner.email,
      address: owner.address,
      isRepresentative: false,
    },
  });

  // Create parent TD (original active assessment)
  const tdParent11 = await prisma.taxDeclaration.create({
    data: {
      propertyId: property.id,
      tdNumber: '2024-NF-ORIGINAL-001',
      assessedValue: new Prisma.Decimal('800000'),
      status: 'ACTIVE',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Much older
    },
  });

  // ─────────────────────────────────────────────────────────────────
  // REQUEST 11-A: Cancellation request at PROCESSING stage
  // ─────────────────────────────────────────────────────────────────
  const trackingNum11a = generateTrackingNumber(11);
  const sr11a = await prisma.serviceRequest.create({
    data: {
      id: uuidv4(),
      trackingNumber: trackingNum11a,
      requestType: 'TAX_DECLARATION',
      createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), // 5 days ago
    },
  });

  const tdReq11a = await prisma.taxDeclarationRequest.create({
    data: {
      id: sr11a.id,
      serviceTypeId: serviceType.id,
      transactionType: 'Cancellation of Assessment Record',
      status: 'FAAS_PREPARED', // Midway through processing
      clientId: owner.id,
      requestorId: requestor11.id,
      assignedAppraiserId: appraiserPersonnel.id,
      taxDeclarationNumber: '2024-NF-001',
      createdAt: sr11a.createdAt,
    },
  });

  // Link property to request
  await prisma.requestProperty.create({
    data: {
      requestId: sr11a.id,
      propertyId: property.id,
      role: 'Subject',
    },
  });

  // FAAS record for cancellation (minimal, no actual inspection)
  await prisma.faasRecord.create({
    data: {
      requestId: sr11a.id,
      appraiserId: appraiserPersonnel.id,
      createdById: appraiserPersonnel.id,
      faasSheetNumber: 'FAAS-11A-2024-001',
      marketValue: new Prisma.Decimal('1250000'),
      assessedValue: new Prisma.Decimal('800000'),
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  });

  // Document uploads (requirements)
  await prisma.documentUpload.create({
    data: {
      requestId: sr11a.id,
      documentType: 'REQUEST_LETTER',
      originalName: 'Cancellation_Request_Letter.pdf',
      storagePath: '/uploads/service11/11a/request_letter.pdf',
      fileSizeBytes: 245000n,
      mimeType: 'application/pdf',
      uploadedAt: sr11a.createdAt,
    },
  });

  // Document output (work-in-progress)
  await prisma.documentOutput.create({
    data: {
      requestId: sr11a.id,
      documentType: 'NOTICE_OF_CANCELLATION',
      documentSubtype: 'Draft',
      storagePath: '/outputs/service11/11a/cancellation_draft.pdf',
      releasedAt: new Date(), // Just created
    },
  });

  // ─────────────────────────────────────────────────────────────────
  // REQUEST 11-B: Cancellation request RELEASED (completed)
  // ─────────────────────────────────────────────────────────────────
  const trackingNum11b = generateTrackingNumber(11);
  const sr11b = await prisma.serviceRequest.create({
    data: {
      id: uuidv4(),
      trackingNumber: trackingNum11b,
      requestType: 'TAX_DECLARATION',
      createdAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000), // 10 days ago
    },
  });

  const tdReq11b = await prisma.taxDeclarationRequest.create({
    data: {
      id: sr11b.id,
      serviceTypeId: serviceType.id,
      transactionType: 'Cancellation of Assessment Record',
      status: 'RELEASED',
      clientId: owner.id,
      requestorId: requestor11.id,
      assignedAppraiserId: appraiserPersonnel.id,
      taxDeclarationNumber: '2024-NF-002',
      releasedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), // Released 1 day ago
      createdAt: sr11b.createdAt,
    },
  });

  await prisma.requestProperty.create({
    data: {
      requestId: sr11b.id,
      propertyId: property.id,
      role: 'Subject',
    },
  });

  // Final FAAS
  const faas11b = await prisma.faasRecord.create({
    data: {
      requestId: sr11b.id,
      appraiserId: appraiserPersonnel.id,
      approvedById: assessorPersonnel.id,
      approvedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      faasSheetNumber: 'FAAS-11B-2024-002',
      marketValue: new Prisma.Decimal('1250000'),
      assessedValue: new Prisma.Decimal('0'), // Cancelled
      createdById: appraiserPersonnel.id,
      updatedById: assessorPersonnel.id,
      createdAt: sr11b.createdAt,
    },
  });

  // Tax Declaration record (cancelled)
  const td11b = await prisma.taxDeclaration.create({
    data: {
      propertyId: property.id,
      tdNumber: '2024-NF-CANCELLED-001',
      assessedValue: new Prisma.Decimal('0'),
      status: 'CANCELLED',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  });

  // Link lineage: original TD → cancelled TD (amendment)
  await prisma.tdLineage.create({
    data: {
      parentTdId: tdParent11.id,
      childTdId: td11b.id,
      lineageType: 'CANCELLATION',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  });

  // Final document output
  await prisma.documentOutput.create({
    data: {
      requestId: sr11b.id,
      documentType: 'NOTICE_OF_CANCELLATION',
      storagePath: '/outputs/service11/11b/cancellation_final.pdf',
      taxDeclarationId: td11b.id,
      releasedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    },
  });

  // Transaction logs
  await prisma.transactionLog.create({
    data: {
      requestId: sr11b.id,
      actorId: appraiserUserAccount.id,
      actionPerformed: 'FAAS_PREPARED',
      fromStatus: 'INSPECTION_SCHEDULED',
      toStatus: 'FAAS_PREPARED',
      remarks: 'Field appraisal completed. Assessment cancelled per owner request.',
      formDataSnapshot: {
        cancelledAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        reason: 'Owner request',
      },
    },
  });

  console.log('✅ Service 11 requests seeded (2 requests)');
  return { sr11a, sr11b, tdReq11a, tdReq11b };
}

async function seedService12Requests(
  owner: any,
  property2a: any,
  property2b: any,
  serviceType: any,
  appraiserPersonnel: any,
  assessorPersonnel: any,
  staffPersonnel: any,
) {
  console.log('📋 Seeding Service 12 requests...');

  // Requestor for Service 12 (company representative)
  const requestor12 = await prisma.requestor.create({
    data: {
      firstName: 'Maria',
      lastName: 'Garcia',
      companyName: owner.companyName,
      contactNumber: '+63918555666',
      email: 'maria.garcia@sunriseprops.com.ph',
      address: owner.address,
      isRepresentative: true,
      representedOwnerId: owner.id,
      authDocumentType: 'Secretary Certificate',
      authDocumentReference: 'SC-2024-001',
    },
  });

  // Create parent TDs for the source properties (pre-consolidation state)
  const tdParent2a = await prisma.taxDeclaration.create({
    data: {
      propertyId: property2a.id,
      tdNumber: '2024-AG-ORIGINAL-001',
      assessedValue: new Prisma.Decimal('3250000'),
      status: 'ACTIVE',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Much older
    },
  });

  const tdParent2b = await prisma.taxDeclaration.create({
    data: {
      propertyId: property2b.id,
      tdNumber: '2024-AG-ORIGINAL-002',
      assessedValue: new Prisma.Decimal('3250000'),
      status: 'ACTIVE',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // Much older
    },
  });

  // ─────────────────────────────────────────────────────────────────
  // REQUEST 12-A: Consolidation request at PROCESSING stage (inspection)
  // ─────────────────────────────────────────────────────────────────
  const trackingNum12a = generateTrackingNumber(12);
  const sr12a = await prisma.serviceRequest.create({
    data: {
      id: uuidv4(),
      trackingNumber: trackingNum12a,
      requestType: 'TAX_DECLARATION',
      createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
    },
  });

  const tdReq12a = await prisma.taxDeclarationRequest.create({
    data: {
      id: sr12a.id,
      serviceTypeId: serviceType.id,
      transactionType: 'Consolidation of Real Property',
      status: 'INSPECTION_IN_PROGRESS',
      clientId: owner.id,
      requestorId: requestor12.id,
      assignedAppraiserId: appraiserPersonnel.id,
      routingSlipNumber: 'RS-12A-2024-001',
      claimingStubNumber: 'CS-12A-2024-001',
      authorityToInspectNo: 'ATI-12A-2024-001',
      createdAt: sr12a.createdAt,
    },
  });

  // Link both properties (source lots to consolidate)
  await prisma.requestProperty.create({
    data: {
      requestId: sr12a.id,
      propertyId: property2a.id,
      role: 'Source',
    },
  });

  await prisma.requestProperty.create({
    data: {
      requestId: sr12a.id,
      propertyId: property2b.id,
      role: 'Source',
    },
  });

  // FAAS record (inspection in progress)
  await prisma.faasRecord.create({
    data: {
      requestId: sr12a.id,
      inspectionDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      appraiserId: appraiserPersonnel.id,
      createdById: appraiserPersonnel.id,
      faasSheetNumber: 'FAAS-12A-2024-001',
      marketValue: new Prisma.Decimal('9500000'),
      assessedValue: new Prisma.Decimal('6500000'),
      faasSheetFilePath: '/uploads/service12/12a/faas_draft.pdf',
      createdAt: sr12a.createdAt,
    },
  });

  // Document uploads
  await prisma.documentUpload.create({
    data: {
      requestId: sr12a.id,
      documentType: 'CONSOLIDATION_REQUEST',
      originalName: 'Consolidation_Letter.pdf',
      storagePath: '/uploads/service12/12a/consolidation_request.pdf',
      fileSizeBytes: 352000n,
      mimeType: 'application/pdf',
    },
  });

  await prisma.documentUpload.create({
    data: {
      requestId: sr12a.id,
      documentType: 'TRANSFER_DOCUMENT',
      originalName: 'Deed_of_Absolute_Sale.pdf',
      storagePath: '/uploads/service12/12a/transfer_document.pdf',
      fileSizeBytes: 485000n,
      mimeType: 'application/pdf',
    },
  });

  // ─────────────────────────────────────────────────────────────────
  // REQUEST 12-B: Consolidation request RELEASED (completed)
  // ─────────────────────────────────────────────────────────────────
  const trackingNum12b = generateTrackingNumber(12);
  const sr12b = await prisma.serviceRequest.create({
    data: {
      id: uuidv4(),
      trackingNumber: trackingNum12b,
      requestType: 'TAX_DECLARATION',
      createdAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000), // 15 days ago
    },
  });

  const tdReq12b = await prisma.taxDeclarationRequest.create({
    data: {
      id: sr12b.id,
      serviceTypeId: serviceType.id,
      transactionType: 'Consolidation of Real Property',
      status: 'RELEASED',
      clientId: owner.id,
      requestorId: requestor12.id,
      assignedAppraiserId: appraiserPersonnel.id,
      routingSlipNumber: 'RS-12B-2024-002',
      claimingStubNumber: 'CS-12B-2024-002',
      authorityToInspectNo: 'ATI-12B-2024-002',
      taxDeclarationNumber: '2024-AG-CONS-001',
      newTaxDeclarationNumber: '2024-AG-CONS-MERGED-001',
      finalSignatureAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
      releasedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      createdAt: sr12b.createdAt,
    },
  });

  // Link properties (source + resulting consolidated lot)
  await prisma.requestProperty.create({
    data: {
      requestId: sr12b.id,
      propertyId: property2a.id,
      role: 'Source',
    },
  });

  await prisma.requestProperty.create({
    data: {
      requestId: sr12b.id,
      propertyId: property2b.id,
      role: 'Source',
    },
  });

  // Final FAAS (approved)
  const faas12b = await prisma.faasRecord.create({
    data: {
      requestId: sr12b.id,
      inspectionDate: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      appraiserId: appraiserPersonnel.id,
      approvedById: assessorPersonnel.id,
      approvedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      faasSheetNumber: 'FAAS-12B-2024-002',
      marketValue: new Prisma.Decimal('9500000'),
      assessedValue: new Prisma.Decimal('6500000'),
      faasSheetFilePath: '/outputs/service12/12b/faas_approved.pdf',
      createdById: appraiserPersonnel.id,
      updatedById: assessorPersonnel.id,
    },
  });

  // Tax Declaration (consolidated from the two parents)
  const td12b = await prisma.taxDeclaration.create({
    data: {
      propertyId: property2a.id, // Link to parent/consolidated property
      tdNumber: '2024-AG-CONS-MERGED-001',
      assessedValue: new Prisma.Decimal('6500000'),
      status: 'CONSOLIDATED',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  });

  // Link lineage: old TDs → new consolidated TD
  await prisma.tdLineage.create({
    data: {
      parentTdId: tdParent2a.id,
      childTdId: td12b.id,
      lineageType: 'CONSOLIDATION_SOURCE',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.tdLineage.create({
    data: {
      parentTdId: tdParent2b.id,
      childTdId: td12b.id,
      lineageType: 'CONSOLIDATION_SOURCE',
      createdById: assessorPersonnel.id,
      createdAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    },
  });

  // Final document output
  await prisma.documentOutput.create({
    data: {
      requestId: sr12b.id,
      documentType: 'NEW_TAX_DECLARATION',
      storagePath: '/outputs/service12/12b/consolidated_td.pdf',
      taxDeclarationId: td12b.id,
      releasedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    },
  });

  // Tax Map
  const taxMap12b = await prisma.taxMap.create({
    data: {
      propertyId: property2a.id,
      mapSheetNumber: 'MAP-12B-2024-001',
      revisionDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.documentOutput.create({
    data: {
      requestId: sr12b.id,
      documentType: 'TAX_MAP',
      storagePath: '/outputs/service12/12b/tax_map.pdf',
      taxMapId: taxMap12b.id,
      releasedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
    },
  });

  console.log('✅ Service 12 requests seeded (2 requests)');
  return { sr12a, sr12b, tdReq12a, tdReq12b };
}

// ============================================================================
// MAIN SEED FUNCTION
// ============================================================================

async function main() {
  try {
    console.log('\n🌱 Starting seed for Services 11 & 12...\n');

    const { appraiserPersonnel, assessorPersonnel, staffPersonnel, appraiserUserAccount } =
      await seedRolesAndPersonnel();

    const { owner1, owner2, property1, property2a, property2b } =
      await seedPropertyOwnersAndProperties();

    const { service11, service12 } = await seedServiceTypes();

    await seedService11Requests(
      owner1,
      property1,
      service11,
      appraiserPersonnel,
      appraiserUserAccount,
      assessorPersonnel,
      staffPersonnel,
    );

    await seedService12Requests(
      owner2,
      property2a,
      property2b,
      service12,
      appraiserPersonnel,
      assessorPersonnel,
      staffPersonnel,
    );

    console.log('\n✨ Seed completed successfully!\n');
    console.log('📊 Summary:');
    console.log('  • 3 Roles + 3 Personnel (2 with UserAccounts)');
    console.log('  • 2 PropertyOwners + 3 Properties');
    console.log('  • 2 ServiceTypes (11 & 12)');
    console.log('  • 4 TaxDeclarationRequests at various stages');
    console.log('  • 4 FAAS Records (appraisals)');
    console.log('  • 4 Tax Declarations (2 original + 2 new/cancelled)');
    console.log('  • 2 TdLineage records (cancellation + consolidation genealogy)');
    console.log('  • 1 Tax Map');
    console.log('  • Document uploads & outputs');
    console.log('\n🧬 Lineage:');
    console.log('  • Service 11: Original TD → Cancelled TD (CANCELLATION)');
    console.log('  • Service 12: TD(Property A) → Consolidated TD (CONSOLIDATION_SOURCE)');
    console.log('  •              TD(Property B) → Consolidated TD (CONSOLIDATION_SOURCE)');
    console.log('\n🔐 Test Login Credentials:');
    console.log('  • Appraiser: appraiser.santos@casad.gov.ph');
    console.log('  • Assessor: assessor.reyes@casad.gov.ph\n');
  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();