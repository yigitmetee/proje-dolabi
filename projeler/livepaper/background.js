// Simgeye tıklayınca yükleme panelini aç (açıksa o sekmeye geçer).
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

// İlk kurulumda paneli bir kez göster.
chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});
