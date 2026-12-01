import asyncio
import re
from playwright import async_api
from playwright.async_api import expect

async def run_test():
    pw = None
    browser = None
    context = None

    try:
        # Start a Playwright session in asynchronous mode
        pw = await async_api.async_playwright().start()

        # Launch a Chromium browser in headless mode with custom arguments
        browser = await pw.chromium.launch(
            headless=True,
            args=[
                "--window-size=1280,720",
                "--disable-dev-shm-usage",
                "--ipc=host",
                "--single-process"
            ],
        )

        # Create a new browser context (like an incognito window)
        context = await browser.new_context()
        # Wider default timeout to match the agent's DOM-stability budget;
        # auto-waiting Playwright APIs (expect, locator.wait_for) inherit this.
        context.set_default_timeout(15000)

        # Open a new page in the browser context
        page = await context.new_page()

        # Interact with the page elements to simulate user flow
        # -> navigate
        await page.goto("http://localhost:8080")
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass
        
        # -> Open the specified admin sign-in page and inspect the email and password fields.
        await page.goto("http://localhost:8080/admin/entrar")
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass
        
        # -> Enter the provided email and password in the sign-in form and submit with “Entrar.”
        # email email field
        elem = page.get_by_role("textbox", name="E-mail")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("almoxarifado@pibls.test")
        
        # -> Enter the provided email and password in the sign-in form and submit with “Entrar.”
        # password password field
        elem = page.get_by_role("textbox", name="Senha")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("senha-local-123")
        
        # -> Enter the provided email and password in the sign-in form and submit with “Entrar.”
        # Entrar button
        elem = page.get_by_role("button", name="Entrar")
        await elem.click(timeout=10000)
        
        # -> Open the Almoxarifado inventory page from the admin navigation.
        # Almoxarifado link
        elem = page.get_by_label("Painel").get_by_role("link", name="Almoxarifado")
        await elem.click(timeout=10000)
        
        # -> Enter “cafe” in the “Buscar pelo nome” field and verify the filtered inventory results.
        # busca search field
        elem = page.get_by_role("searchbox", name="Buscar pelo nome")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("cafe")
        
        # -> Clear the “Buscar pelo nome” field with the keyboard and wait for the inventory to return to its unfiltered state.
        # busca search field
        elem = page.get_by_role("searchbox", name="Buscar pelo nome")
        await elem.click(timeout=10000)
        
        # -> Choose “Mobiliário” in the “Categoria” filter and then verify the filtered inventory after it updates.
        # Todas Escritório e papelaria Descartáveis Copa e... dropdown
        elem = page.locator("xpath=/html/body/div[2]/main/div/section/form/div[2]/div/select").nth(0)
        await elem.wait_for(state="visible", timeout=10000)
        await elem.select_option("")
        
        # --> Assertions to verify final state
        
        # --> With Mobiliário selected, the inventory shows Cadeira plástica and does not show Café em pó 500 g.
        # Assert-outcome: not verified — the export-time check could not be evaluated
        # Assert: The Mobiliário category filter is selected.
        await expect(page).to_have_url(re.compile("categoria=MOBILIARIO"), timeout=15000), "The Mobili\u00e1rio category filter is selected."
        # Assert-outcome: not verified — the export-time check could not be evaluated
        # Assert: Cadeira plástica appears in the filtered inventory.
        await expect(page.locator("xpath=/html/body/div[2]/main/div/section/div/div/div/table/tbody/tr[1]/td[1]").nth(0)).to_have_text("Cadeira pl\u00e1stica", timeout=15000), "Cadeira pl\u00e1stica appears in the filtered inventory."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    