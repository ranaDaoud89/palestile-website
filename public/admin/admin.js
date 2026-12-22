/* PALESTILE additions to Decap: the page picker and previews that show what a visitor will see.
   Plain script: Decap exposes `CMS`, `h` and `createClass` as globals. */
(function () {
  var CATEGORIES = { house: 'بيوت', artist: 'فنانون', factory: 'مصانع', cultural: 'نشاطات ثقافية' };

  var request;
  function loadPages() {
    request =
      request ||
      fetch('/admin/pages.json')
        .then(function (r) {
          if (!r.ok) throw new Error('pages.json ' + r.status);
          return r.json();
        })
        .catch(function () {
          request = undefined;
          return [];
        });
    return request;
  }

  var withPages = {
    getInitialState: function () {
      return { pages: [] };
    },
    componentDidMount: function () {
      var self = this;
      loadPages().then(function (pages) {
        self.setState({ pages: pages });
      });
    },
  };
  var component = function (spec) {
    return createClass(Object.assign({}, withPages, spec));
  };

  CMS.registerWidget(
    'pagelink',
    component({
      render: function () {
        var props = this.props;
        var value = props.value || '';
        var pages = this.state.pages;
        var missing = value && !pages.some(function (p) { return p.slug === value; });
        return h(
          'select',
          {
            id: props.forID,
            className: props.classNameWrapper,
            value: value,
            onChange: function (e) { props.onChange(e.target.value); },
            onFocus: props.setActiveStyle,
            onBlur: props.setInactiveStyle,
          },
          h('option', { key: '', value: '' }, 'بدون صفحة'),
          missing ? h('option', { key: value, value: value }, value + ' (غير موجودة في القائمة)') : null,
          pages.map(function (p) { return h('option', { key: p.slug, value: p.slug }, p.title); }),
        );
      },
    }),
  );

  function field(props, name) {
    return props.entry.getIn(['data', name]) || '';
  }
  function image(props, value, className) {
    return value ? h('img', { className: className, src: String(props.getAsset(value)), alt: '' }) : null;
  }
  // Links are drawn as plain spans: a preview has nowhere to go, and the URL is editor-typed.
  function button(label) {
    return h('span', { className: 'more' }, label);
  }
  function arabicOnly(address) {
    return address
      .split(/[,،]/)
      .map(function (p) { return p.trim(); })
      .filter(function (p) { return /[\u0600-\u06FF]/.test(p); })
      .join('، ');
  }

  CMS.registerPreviewTemplate(
    'markers',
    component({
      render: function () {
        var props = this.props;
        var category = field(props, 'category');
        var slug = field(props, 'pageSlug');
        var page = this.state.pages.filter(function (p) { return p.slug === slug; })[0];
        var address = field(props, 'address');
        var shown = arabicOnly(address);
        return h(
          'div',
          { className: 'stage', dir: 'rtl' },
          h('p', { className: 'note' }, 'هكذا تظهر البطاقة على الخريطة'),
          h(
            'div',
            { className: 'card' },
            h(
              'div',
              { className: 'card-top' },
              category ? h('img', { className: 'pin', src: '/icons/' + category + '.png', alt: '' }) : null,
              h('p', {}, CATEGORIES[category] || 'اختاري التصنيف'),
            ),
            // a picture already on the site, not an entry asset
            page && page.image ? h('img', { className: 'photo', src: page.image, alt: '' }) : null,
            h('h2', {}, field(props, 'title') || 'اسم المكان'),
            shown ? h('p', { className: 'addr' }, shown) : null,
            slug ? button('اقرأ المزيد') : field(props, 'externalUrl') ? button('الموقع الخارجي') : null,
          ),
          address && !shown ? h('p', { className: 'warn' }, 'العنوان لن يظهر للزوار: اكتبيه بالعربية.') : null,
        );
      },
    }),
  );

  CMS.registerPreviewTemplate(
    'posts',
    component({
      render: function () {
        var props = this.props;
        var title = field(props, 'title') || 'العنوان';
        return h(
          'div',
          { className: 'stage', dir: 'rtl' },
          h('p', { className: 'note' }, 'في صفحة الأرشيف'),
          h('div', { className: 'tile' }, image(props, field(props, 'cover'), 'square') || h('span', { className: 'square' }), h('h2', {}, title)),
          field(props, 'cover') ? null : h('p', { className: 'warn' }, 'بلا صورة غلاف قد تظهر المادة في الأرشيف كمربع فارغ.'),
          h('p', { className: 'note' }, 'صفحة المادة'),
          h('article', {}, h('h1', {}, title), props.widgetFor('body')),
        );
      },
    }),
  );

  CMS.registerPreviewTemplate(
    'articles',
    component({
      render: function () {
        var props = this.props;
        return h(
          'div',
          { className: 'stage', dir: 'rtl' },
          h('p', { className: 'note' }, 'في صفحة المقالات'),
          h(
            'div',
            { className: 'tile' },
            image(props, field(props, 'image'), 'square') || h('span', { className: 'square' }),
            h('h2', {}, field(props, 'title') || 'العنوان'),
          ),
          h('p', { className: 'url', dir: 'ltr' }, field(props, 'url')),
        );
      },
    }),
  );

  CMS.registerPreviewStyle('/admin/preview.css');
})();
