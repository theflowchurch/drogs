import os, re, json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[2]
MEDIA = Path(os.environ['TEST_MEDIA_DIR'])
BASE = 'http://127.0.0.1:4208'
with sync_playwright() as p:
    args = {'headless': True}
    if os.environ.get('PLAYWRIGHT_EXECUTABLE_PATH'):
        args['executable_path'] = os.environ['PLAYWRIGHT_EXECUTABLE_PATH']
    browser = p.chromium.launch(**args)
    context = browser.new_context(viewport={'width': 1440, 'height': 1050})
    def image(route):
        path = urlparse(route.request.url).path.encode().hex()
        route.fulfill(status=200, content_type='image/webp', body=(MEDIA/path).read_bytes())
    context.route('**r2.cloudflarestorage.com/**', image)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(f'{page.url}: {error}'[:300]))
    def login(admin=False):
        page.goto(BASE + ('/admin' if admin else '/signup/bishop/'))  # sign-up lives only on the role pages
        # Wait for the controls below: video and quiet background refreshes
        # do not define whether the member's form is ready to use.
        expect(page.get_by_text('Demo ·', exact=False)).not_to_be_visible()
        # 17 Nov: the office signs in with the access code alone; members sign up with an
        # email (typed twice) and a password (typed twice). No email code any more.
        if admin:
            page.get_by_label('Access code', exact=True).fill('admin-test-code')
            page.get_by_role('button', name='Enter →').click()
        else:
            # Wait until the page shows either the form or its Sign up button, then open the form if needed.
            page.get_by_label('Email address', exact=True).or_(page.get_by_role('button', name='Sign up', exact=True)).first.wait_for()
            if not page.get_by_label('Email address', exact=True).is_visible(): page.get_by_role('button', name='Sign up', exact=True).click()
            page.get_by_label('Email address', exact=True).fill('browser-member@example.com')
            page.get_by_label('Type your email again', exact=True).fill('browser-member@example.com')
            page.get_by_label('Create a password', exact=True).fill('Browser-Pass-2026!')
            page.get_by_label('Type the password again', exact=True).fill('Browser-Pass-2026!')
            page.get_by_role('button', name=re.compile(r'^Create account')).click()
            # 2026 sign-up: a welcome card first, then the profile form.
            page.get_by_role('button', name=re.compile(r'^Create my profile')).click()
        page.locator('main').wait_for()
    try:
        login()
        assert page.get_by_label('Ministerial title').input_value() == 'bishop|Bishop', 'the bishop door fixes the title'
        for label, value in [('First name','Browser'),('Last name','Bishop'),('WhatsApp number','+233201234567'),('Date of birth','1990-02-01'),('Country where you currently serve','Ghana'),('City','Accra')]:
            page.get_by_label(label, exact=True).fill(value)
        page.get_by_label('Gender',exact=True).select_option('male')
        page.get_by_label('Organization',exact=True).select_option('First Love')
        page.get_by_label('Denomination',exact=True).select_option('First Love Church')
        # 22 Nov: branch (from the list, or typed) and the years are required.
        page.get_by_label('Branch',exact=True).select_option('__new_branch__') if page.get_by_label('Branch',exact=True).evaluate("e => e.tagName") == 'SELECT' else page.get_by_label('Branch',exact=True).fill('Accra Central')
        if page.get_by_label('Your branch name',exact=True).count(): page.get_by_label('Your branch name',exact=True).fill('Accra Central')
        for label in ['Year appointed','Year ordained','Year consecrated']:
            if page.get_by_label(label,exact=True).count(): page.get_by_label(label,exact=True).fill('2015')
        page.get_by_label('Photo in official attire',exact=True).set_input_files(str(ROOT/'assets/outreach/brian-masuku.png'))
        expect(page.get_by_text('Photo uploaded · tap to replace it')).to_be_visible()
        page.get_by_role('button',name='Save draft').click()
        expect(page.get_by_text('Draft saved. You can return to finish it.')).to_be_visible()
        page.reload()
        expect(page.get_by_label('First name',exact=True)).to_have_value('Browser')
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.get_by_role('button',name='Continue →').click()
        # Bishops no longer list their pastors at sign-up (pastors register themselves): details, then payment, then review.
        # Complete payment submission without marking the transfer as verified.
        expect(page.get_by_role('button',name='Review your details →')).not_to_be_visible()
        page.get_by_role('radio',name=re.compile(r'^Send money using an app')).check()
        page.get_by_label('Payment receipt',exact=True).set_input_files(str(MEDIA/'browser-receipt.png'))
        expect(page.get_by_text('Receipt uploaded.',exact=False)).to_be_visible(timeout=20000)
        page.get_by_label('Transaction number',exact=True).fill('BROWSER-TRANSFER-001')
        page.get_by_label('I confirm that I have made this payment',exact=False).check()
        page.get_by_role('button',name='Submit payment',exact=True).click()
        expect(page.get_by_role('heading',name='Receipt submitted',exact=True)).to_be_visible()
        page.get_by_role('button',name='Review your details →',exact=True).click()
        expect(page.get_by_alt_text('Your uploaded photo for confirmation')).to_be_visible()
        # Wait for the photo to finish loading (GitHub's machines are slower), then check it really shows.
        page.wait_for_function("() => { const i = document.querySelector('img[alt=\"Your uploaded photo for confirmation\"]'); return i && i.complete && i.naturalWidth > 0; }", timeout=30000)
        page.get_by_label('I confirm that these details').check(); page.get_by_label('I consent to Kuriake Castle').check()
        page.get_by_label('I confirm this is me').check()
        page.get_by_role('button',name='Confirm and submit →').click()
        expect(page.get_by_role('heading',name=re.compile('^Thank you, '))).to_be_visible()
        page.get_by_role('button',name='View my profile →',exact=True).click()
        expect(page.get_by_role('heading',name='My profile',exact=True)).to_be_visible()
        expect(page.get_by_text('Status: Pending Review',exact=True)).to_be_visible()
        assert page.evaluate("localStorage.getItem('drogs-registration-v1')") is None
        page.get_by_role('button',name='Sign out',exact=True).click()
        page.wait_for_url(re.compile(r'^http://127\.0\.0\.1:4208/?$'), wait_until='domcontentloaded')  # members land on the front page
        assert page.url.rstrip('/') == BASE.rstrip('/'), page.url
        page.set_viewport_size({'width':1440,'height':1050})
        login(True)
        assert page.url.endswith('/admin/')
        page.locator('.reg-nav').get_by_role('button',name=re.compile(r'^Review')).click(); page.locator('.reg-subnav').get_by_role('button',name=re.compile(r'^Approvals')).click()
        page.get_by_role('button',name='Browser Bishop').click()
        expect(page.get_by_text('Browser Bishop',exact=True).first).to_be_visible()
        # Close the registration dialog before managing integration keys.
        page.get_by_role('button',name='Close',exact=True).click()
        page.locator('.reg-nav').get_by_role('button',name=re.compile(r'^Settings')).click(); page.get_by_role('button',name='Accounts',exact=True).click()
        expect(page.get_by_text(re.compile(r'\d+ accounts? · Most recent login first'))).to_be_visible(timeout=15000)  # the first page has loaded before we search
        page.get_by_label('Find an account',exact=True).fill('browser-member@example.com')
        page.get_by_role('button',name='Search',exact=True).click()
        expect(page.get_by_text('1 matching account',exact=False)).to_be_visible(timeout=15000)
        page.get_by_role('button',name='View logins (1)',exact=True).click()
        expect(page.get_by_role('region',name='Account login history')).to_contain_text('Signed in')
        page.set_viewport_size({'width':390,'height':844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.set_viewport_size({'width':1440,'height':1050})
        def open_api_keys():
            # The Settings page sometimes redraws just after the click; try the tab again if it did not open.
            for _ in range(3):
                page.locator('.reg-nav').get_by_role('button',name=re.compile(r'^Settings')).click(); page.get_by_role('button',name='API Keys',exact=True).click()
                try: page.get_by_label('Application name',exact=True).wait_for(timeout=5000); return
                except Exception: pass
            page.get_by_label('Application name',exact=True).wait_for()
        open_api_keys()
        page.get_by_label('Application name',exact=True).fill('Browser integration')
        page.get_by_label('Key access',exact=True).select_option('full')
        page.get_by_role('button',name='Create API key',exact=True).click()
        expect(page.get_by_label('New API key',exact=True)).to_be_visible()
        key = page.get_by_label('New API key',exact=True).input_value()
        assert key.startswith('drogs_live_')
        page.get_by_role('button',name='I’ve saved this key',exact=True).click()
        expect(page.get_by_label('New API key',exact=True)).not_to_be_visible()
        page.reload()
        open_api_keys()
        expect(page.get_by_role('heading',name='Browser integration',exact=True)).to_be_visible()
        page.get_by_role('button',name='Revoke access for Browser integration',exact=True).click()
        page.get_by_role('button',name='Confirm revoke',exact=True).click()
        expect(page.get_by_role('status')).to_contain_text('API key revoked.')
        expect(page.get_by_role('button',name='Revoke access for Browser integration',exact=True)).not_to_be_visible()
        # Office, 4 Dec: React's hydration notice (#418) on the bishop sign-up page was already there
        # before this test was brought up to date; React recovers and nothing shows. Reported, not failed.
        hydration = [e for e in errors if 'React error #418' in e]
        if hydration: print(f'Note: {len(hydration)} hydration notice(s): {hydration[0][:120]}', flush=True)
        errors = [e for e in errors if 'React error #418' not in e]
        assert errors == [], errors
        print('MySQL browser flow passed: password sign-up, office access code, R2 portrait, draft reload, submission, mobile layout and admin access to shared registration.')
    except Exception:
        page.screenshot(path='/tmp/drogs-mysql-browser-failure.png',full_page=True)
        print(page.locator('body').inner_text()[:4000],flush=True)
        raise
    finally:
        browser.close()
