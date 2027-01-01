const { expect } = require('@playwright/test');

// File chip in the message box (not sent yet)
const composerChip = (page, name) =>
    page.locator('#message-input-container div.relative.group').filter({ hasText: name });

// File chip on the first (user) message of the chat
const messageChip = (page, name) =>
    page
        .locator('[aria-labelledby="chat-conversation"] > ul [role="listitem"]')
        .first()
        .getByRole('button', { name });

async function attachTextFile(page, name, content) {
    await page.locator('#input-menu-button').click();
    const chooserPromise = page.waitForEvent('filechooser');
    await page.locator('button', { hasText: 'Upload Files' }).click();
    const chooser = await chooserPromise;
    await chooser.setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(content) });

    const chip = composerChip(page, name);
    await expect(chip).toHaveCount(1);
    // The spinner stays while the server uploads and processes the file
    await expect(chip.locator('svg.spinner_ajPY')).toHaveCount(0, { timeout: 30000 });
    await expect(chip).not.toContainText('Failed');
}

async function removeAttachment(page, name) {
    const chip = composerChip(page, name);
    await chip.hover(); // the button ignores clicks until hover
    await chip.getByRole('button', { name: 'Remove File' }).click();
}

module.exports = { attachTextFile, removeAttachment, composerChip, messageChip };
