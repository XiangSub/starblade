// 检查用：从标题进城。没有存档时会先问难度、角色、兵器，一路用现在选中的
export async function enterCity(page) {
  await page.click("#btn-adventure");
  while (await page.evaluate(() => !!document.querySelector("#new-game:not(.hidden)"))) await page.keyboard.press("Enter");
}
