'use strict';
window.openHompy = function (href) {
  try {
    var w = window.open(href, 'jjalmiHompy', 'width=900,height=600,menubar=no,toolbar=no,location=no,status=no');
    if (!w) window.location.href = href;
  } catch (e) {
    window.location.href = href;
  }
  return false;
};
