import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInquiriesCsv,
  escapeCsvCell,
  neutralizeCsvFormula,
} from './exportHelpers.ts';
import type { ServiceInquiry } from '../types.ts';

test('neutralizeCsvFormula prefixes potentially executable spreadsheet characters', () => {
  assert.equal(neutralizeCsvFormula('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(neutralizeCsvFormula('+12345'), "'+12345");
  assert.equal(neutralizeCsvFormula('-100'), "'-100");
  assert.equal(neutralizeCsvFormula('@cmd'), "'@cmd");
  assert.equal(neutralizeCsvFormula('  =HYPERLINK()'), "'  =HYPERLINK()");
  assert.equal(neutralizeCsvFormula('Normal Customer'), 'Normal Customer');
  assert.equal(neutralizeCsvFormula(''), '');
});

test('escapeCsvCell double-quotes and neutralizes formula cells cleanly', () => {
  assert.equal(escapeCsvCell('Hello "World"'), '"Hello ""World"""');
  assert.equal(escapeCsvCell('=1+1'), '"\'=1+1"');
  assert.equal(escapeCsvCell(null), '""');
  assert.equal(escapeCsvCell(250), '"250"');
});

test('buildInquiriesCsv formats UTF-8 BOM, headers, and neutralized rows', () => {
  const sample: ServiceInquiry[] = [
    {
      id: 'inq-1',
      referenceCode: 'OR-8841',
      kind: 'shop_order',
      name: '=TestUser',
      contactMethod: 'whatsapp',
      contactValue: '+8801711000000',
      serviceId: 'cart',
      serviceTitle: 'Field Hoodie',
      targetScope: 'Dhaka',
      urgency: 'standard',
      message: 'Line1\nLine2',
      status: 'new',
      adminNote: '',
      paymentMethod: 'bkash',
      paymentSenderNumber: '01711000000',
      paymentTrxId: 'TRX8899',
      paymentVerified: true,
      deliveryZone: 'inside_dhaka',
      deliveryFee: 60,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ];
  const csv = buildInquiriesCsv(sample);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('"\'=TestUser"'), true);
  assert.equal(csv.includes('"TRX8899"'), true);
  assert.equal(csv.includes('"Yes"'), true);

  const emptyCsv = buildInquiriesCsv([]);
  assert.equal(emptyCsv.split('\r\n').length, 1);
});
