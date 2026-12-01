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
        
        # -> Open the admin sign-in page and inspect the sign-in form.
        await page.goto("http://localhost:8080/admin/entrar\ufe0f")
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass
        
        # -> Enter the supplied email and password, then submit the admin sign-in form.
        # email email field
        elem = page.get_by_role("textbox", name="E-mail")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("almoxarifado@pibls.test")
        
        # -> Enter the supplied email and password, then submit the admin sign-in form.
        # password password field
        elem = page.get_by_role("textbox", name="Senha")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("senha-local-123")
        
        # -> Enter the supplied email and password, then submit the admin sign-in form.
        # Entrar button
        elem = page.get_by_role("button", name="Entrar")
        await elem.click(timeout=10000)
        
        # -> Open the Almoxarifado section from the admin dashboard.
        # Almoxarifado link
        elem = page.get_by_label("Painel").get_by_role("link", name="Almoxarifado")
        await elem.click(timeout=10000)
        
        # -> Open the “Novo item” form to begin creating the requested inventory item.
        # Novo item link
        elem = page.get_by_role("link", name="Novo item")
        await elem.click(timeout=10000)
        
        # -> Fill the item form with “TS Balde v7ej8,” category “Copa e cozinha,” type “Material de consumo,” unit “Unidade,” and initial quantity 5.
        # name text field
        elem = page.get_by_role("textbox", name="Nome")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("TS Balde v7ej8")
        
        # -> Fill the item form with “TS Balde v7ej8,” category “Copa e cozinha,” type “Material de consumo,” unit “Unidade,” and initial quantity 5.
        # Escolha… Escritório e papelaria Descartáveis Copa... dropdown
        elem = page.locator("xpath=/html/body/div[2]/main/div/form/div[2]/div/select").nth(0)
        await elem.wait_for(state="visible", timeout=10000)
        await elem.select_option("")
        
        # -> Fill the item form with “TS Balde v7ej8,” category “Copa e cozinha,” type “Material de consumo,” unit “Unidade,” and initial quantity 5.
        # kind radio button
        elem = page.get_by_role("radio", name="Material de consumo")
        await elem.click(timeout=10000)
        
        # -> Fill the item form with “TS Balde v7ej8,” category “Copa e cozinha,” type “Material de consumo,” unit “Unidade,” and initial quantity 5.
        # Escolha… Unidade Pacote Caixa Resma Rolo Frasco... dropdown
        elem = page.locator("xpath=/html/body/div[2]/main/div/form/div[3]/div/div/select").nth(0)
        await elem.wait_for(state="visible", timeout=10000)
        await elem.select_option("")
        
        # -> Fill the item form with “TS Balde v7ej8,” category “Copa e cozinha,” type “Material de consumo,” unit “Unidade,” and initial quantity 5.
        # initial_quantity text field
        elem = page.get_by_role("textbox", name="Quantidade inicial")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("5")
        
        # -> Click “Salvar” and verify the item page displays “TS Balde v7ej8”.
        # Salvar button
        elem = page.get_by_role("button", name="Salvar")
        await elem.click(timeout=10000)
        
        # -> Open the “Saída” stock movement form for TS Balde v7ej8.
        # Saída button
        elem = page.get_by_role("button", name="Saída")
        await elem.click(timeout=10000)
        
        # -> Enter a quantity of 1 and submit “Registrar saída” for TS Balde v7ej8.
        # amount text field
        elem = page.get_by_role("textbox", name="Quantidade")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("1")
        
        # -> Enter a quantity of 1 and submit “Registrar saída” for TS Balde v7ej8.
        # Registrar button
        elem = page.get_by_role("button", name="Registrar")
        await elem.click(timeout=10000)
        
        # -> Open the inventory movements page to filter and verify movements for TS Balde v7ej8.
        await page.goto("http://localhost:8080/admin/almoxarifado/movimentacoes")
        try:
            await page.wait_for_load_state("domcontentloaded", timeout=5000)
        except Exception:
            pass
        
        # -> Enter “TS Balde v7ej8” in the Item filter and inspect the matching suggestion.
        # item text field
        elem = page.get_by_role("combobox", name="Item")
        await elem.wait_for(state="visible", timeout=10000)
        await elem.fill("TS Balde v7ej8")
        
        # -> Open the “Item” filter’s suggestion list for “TS Balde v7ej8.”
        # item text field
        elem = page.get_by_role("combobox", name="Item")
        await elem.click(timeout=10000)
        
        # -> Set the “Tipo” filter to “Saída” and verify that only the target item’s withdrawal row remains.
        # Todos Saldo inicial Entrada Saída Ajuste de... dropdown
        elem = page.locator("xpath=/html/body/div[2]/main/div/section/form/div[3]/div/select").nth(0)
        await elem.wait_for(state="visible", timeout=10000)
        await elem.select_option("")
        
        # --> Assertions to verify final state
        
        # --> The filtered movements table shows one “Saída” row for TS Balde v7ej8.
        # Assert-outcome: not verified — the export-time check could not be evaluated
        # Assert: The table shows one row for TS Balde v7ej8.
        await expect(page.locator("xpath=/html/body/div[2]/main/div/section/div/div/div/table/tbody/tr/td[2]/a")).to_have_count(1, timeout=15000), "The table shows one row for TS Balde v7ej8."
        # Assert-outcome: not verified — the export-time check could not be evaluated
        # Assert: The row’s movement type is Saída.
        await expect(page.locator("xpath=/html/body/div[2]/main/div/section/div/div/div/table/tbody/tr/td[3]").nth(0)).to_have_text("Sa\u00edda", timeout=15000), "The row\u2019s movement type is Sa\u00edda."
        await asyncio.sleep(5)

    finally:
        if context:
            await context.close()
        if browser:
            await browser.close()
        if pw:
            await pw.stop()

asyncio.run(run_test())
    