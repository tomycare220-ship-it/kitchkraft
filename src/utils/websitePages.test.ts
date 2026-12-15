import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  WEBSITE_PAGE_KEYS,
  buildDefaultWebsiteGlobalSettings,
  buildDefaultWebsitePages,
  isValidWebsitePageKey,
  sanitizeCmsHexColor,
  sanitizeCmsUrl,
  sanitizeWebsitePageContent,
} from './websitePages';
import { canEmployeeAccessModule, hasEmployeePermission } from './erpRbac';

describe('Website Page Management & Security Helpers', () => {
  it('initializes all 7 website pages matching main navigation menu', () => {
    const pages = buildDefaultWebsitePages();
    assert.deepEqual(Object.keys(pages), WEBSITE_PAGE_KEYS);
    assert.equal(WEBSITE_PAGE_KEYS.length, 7);
    for (const key of WEBSITE_PAGE_KEYS) {
      assert.ok(isValidWebsitePageKey(key));
      assert.equal(pages[key].published.pageKey, key);
      assert.equal(pages[key].draft.pageKey, key);
      assert.equal(pages[key].hasUnpublishedChanges, false);
      assert.equal(pages[key].isPublished, true);
    }
  });

  it('sanitizes dangerous URL schemes and preserves valid links/uploads', () => {
    assert.equal(sanitizeCmsUrl('javascript:alert(1)'), '');
    assert.equal(sanitizeCmsUrl('data:text/html,<script>alert(1)</script>'), '');
    assert.equal(sanitizeCmsUrl('data:image/svg+xml;base64,PHN2Zz4='), '');
    assert.equal(sanitizeCmsUrl('https://kitchkraft.in/catalog'), 'https://kitchkraft.in/catalog');
    assert.equal(sanitizeCmsUrl('/api/uploads/website/banner-1.png'), '/api/uploads/website/banner-1.png');
    assert.equal(sanitizeCmsUrl('catalog'), 'catalog');
    assert.equal(sanitizeCmsHexColor('#0f294d'), '#0f294d');
    assert.equal(sanitizeCmsHexColor('red; expression(1)', '#1e3a8a'), '#1e3a8a');
  });

  it('sanitizes and orders sections inside WebsitePageContent', () => {
    const pages = buildDefaultWebsitePages();
    const cleaned = sanitizeWebsitePageContent({
      ...pages.home.draft,
      primaryCtaLink: 'javascript:evil()',
      sections: [
        {
          id: 's2',
          title: 'Second',
          body: 'Body 2',
          buttonLink: 'https://example.com',
          enabled: true,
          order: 2,
        },
        {
          id: 's1',
          title: 'First',
          body: 'Body 1',
          buttonLink: 'javascript:bad()',
          enabled: true,
          order: 0,
        },
      ],
    });
    assert.equal(cleaned.primaryCtaLink, '');
    assert.equal(cleaned.sections[0].id, 's1');
    assert.equal(cleaned.sections[0].buttonLink, '');
    assert.equal(cleaned.sections[1].id, 's2');
    assert.equal(cleaned.sections[1].buttonLink, 'https://example.com');
  });

  it('enforces page-wise Website Management RBAC for Super Admin vs Sales Manager & Accountant', () => {
    const superAdmin = { role: 'super_admin' as const };
    const salesManager = { role: 'sales_manager' as const };
    const accountant = { role: 'accountant' as const };
    const salesWithHomeGrant = {
      role: 'sales_manager' as const,
      permissions: ['products.view' as const, 'cms.home' as const],
    };

    assert.equal(canEmployeeAccessModule(superAdmin, 'web-home'), true);
    assert.equal(canEmployeeAccessModule(superAdmin, 'web-contact'), true);
    assert.equal(canEmployeeAccessModule(superAdmin, 'web-global'), true);

    assert.equal(canEmployeeAccessModule(salesManager, 'web-home'), false);
    assert.equal(canEmployeeAccessModule(salesManager, 'web-global'), false);
    assert.equal(canEmployeeAccessModule(accountant, 'web-home'), false);
    assert.equal(canEmployeeAccessModule(accountant, 'web-contact'), false);

    assert.equal(canEmployeeAccessModule(salesWithHomeGrant, 'web-home'), true);
    assert.equal(canEmployeeAccessModule(salesWithHomeGrant, 'web-contact'), false);
    assert.equal(hasEmployeePermission(salesWithHomeGrant, 'cms.home'), true);
    assert.equal(hasEmployeePermission(salesWithHomeGrant, 'cms.about'), false);
  });

  it('builds default Website Global Settings preserving nav items for all 7 pages', () => {
    const global = buildDefaultWebsiteGlobalSettings();
    assert.equal(global.navItems.length, 7);
    assert.equal(global.navItems[0].key, 'home');
    assert.equal(global.navItems[6].key, 'contact');
  });
});
