module.exports = {
  project: {kepler: {sourceDir: '.'}},
  dependency: {platforms: {kepler: {autolink: {
    BiliCast: {
      libraryName: 'libbilicast.so', provider: 'application',
      linkDynamic: true, components: [], turbomodules: ['Cast'],
    },
  }}}},
};
