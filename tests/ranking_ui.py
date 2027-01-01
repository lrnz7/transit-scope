"""Run against a local Vite server with Playwright and Chromium."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

url = os.getenv('TEST_URL', 'http://localhost:5173')
with sync_playwright() as playwright, TemporaryDirectory() as folder:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM', '/usr/bin/chromium'))
    for width, height in [(1280, 800), (768, 800), (390, 844), (360, 740), (320, 800)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page.set_default_timeout(6000)
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        page.route('https://**/*', lambda route: route.abort())
        page.goto(url)
        def click(name):
            page.get_by_role('button', name=name, exact=True).click()
        def expand():
            if width < 760 and page.locator('main').get_attribute('data-sheet') != 'full':
                click('Buka laporan lengkap')
        def place(i):
            surface = page.locator('.map')
            surface.focus()
            for _ in range(i):
                surface.press('ArrowRight')
            page.wait_for_timeout(300)
            surface.press('Enter')
            expand()
        def check_size():
            assert page.locator('.sheet-body').evaluate('(e) => e.scrollWidth <= e.clientWidth'), width
        def check_empty():
            page.get_by_text('Pilih lokasi di peta atau cari alamat untuk melihat skor aksesnya.').wait_for()
            assert not page.locator('.pin, .calculation, .ranking, .index-score').count()
            assert not page.get_by_role('button', name='Hapus semua').count()
            assert not page.get_by_role('button', name='Bandingkan').count()
        check_empty()
        assert page.title() == 'Jangkau — Peta Akses Jabodetabek'
        assert page.locator('h1').inner_text() == 'Jangkau'
        assert 'Jangkau' in page.locator('meta[name=description]').get_attribute('content')
        place(0)
        click('Kereta + Tol')
        page.wait_for_selector('.arterial')
        assert not page.locator('.calculation').evaluate('e => e.open')
        click('Tol')
        assert page.locator('.gate-list a').count() == 3
        assert 'origin=-6.1754,106.8272&destination=' in page.locator('.gate-list a').first.get_attribute('href')
        click('Bandingkan')
        place(1)
        click('Transit')
        assert page.locator('.slot-pair strong').count() == 2
        click('Tukar A ↔ B')
        click('Hapus semua')
        check_empty()
        place(0)
        expect(page.get_by_role('button', name='Pin B', exact=True)).to_have_attribute('aria-pressed', 'true')
        assert not page.get_by_role('button', name='Hapus semua').count()
        place(1)
        click('Kereta + Tol')
        page.get_by_label('Label Pin B').fill('Kos B')
        assert page.locator('.index-score').count() == 2
        click('+ Tambah pin')
        click('Batal')
        expand()
        for i in range(3, 6):
            click('+ Tambah pin')
            place(i)
            assert page.locator('.ranking tbody tr[data-active]').count() == i
            assert page.locator('.ranking th').all_inner_texts() == ['#', 'Label', 'Skor', '×']
            button = page.locator('.ranking tr[data-active=true] td:nth-child(2) button')
            button.click()
            chips = page.locator('.indicators > span')
            assert [text.split()[0] for text in chips.all_inner_texts()] == ['Kereta', 'Tol', 'Jalan']
            assert chips.evaluate_all('(els) => els.every(e => e.scrollWidth <= e.clientWidth)')
            check_size()
            button.click()
        assert not page.get_by_text('+ Tambah pin').count()
        page.get_by_label('Label Pin E').fill('NamaSangatPanjangE')
        scores = list(map(int, page.locator('.ranking tr[data-active] td:nth-child(3) span').all_inner_texts()))
        assert scores == sorted(scores, reverse=True)
        expect(page.locator('.compare-metric')).to_have_text('Kereta + Tol')
        expect(page.locator('.rank-detail')).to_have_count(5)
        assert page.locator('.ranking tr[data-active]').evaluate_all("""rows => rows.every(row => {
          const score = row.cells[2].querySelector('span').getBoundingClientRect()
          const del = row.cells[3].querySelector('button').getBoundingClientRect()
          return del.left - score.right >= 8 && del.width >= 44 && del.height >= 44
        })""")
        page.locator('.ranking td:nth-child(2) button').first.click()
        page.wait_for_selector('.indicators')
        assert page.locator('.gate-list a').count() == 3
        check_size()
        click('Atur bobot sendiri')
        page.get_by_label('Bobot kereta').press('ArrowRight')
        page.get_by_text('Rincian hitungan').click()
        assert 'kereta 51%' in page.locator('.calculation').inner_text()
        assert page.locator('.calculation section').count() == 5
        with page.expect_download() as info:
            click('Unduh CSV')
        assert info.value.suggested_filename == 'Jangkau-SAW.csv'
        target = Path(folder) / info.value.suggested_filename
        info.value.save_as(target)
        data = target.read_text(encoding='utf-8-sig')
        assert 'Kos B' in data and len(data.splitlines()) == 7
        assert 'Skor dasar:' in page.locator('.calculation').inner_text()
        for detail in page.locator('.calculation section').all_inner_texts():
            assert 'Jalan utama ' in detail and 'potongan' in detail
        assert 'Skor akhir:' in page.locator('.calculation').inner_text()
        check_size()
        click('Hapus semua')
        check_empty()
        place(0)
        expect(page.get_by_role('button', name='Pin B', exact=True)).to_have_attribute('aria-pressed', 'true')
        place(1)
        click('+ Tambah pin')
        place(2)
        click('Hapus Pin C')
        assert page.locator('.index-score').count() == 2
        click('Satu lokasi')
        assert page.locator('.index-score').count() == 1
        assert not errors, errors
        print('PASS', width, scores)
        page.close()
    browser.close()
