import {platformBrowser} from '@angular/platform-browser';
import {AppModule} from './app/app.module';

const init = async () => {
  try {
    await platformBrowser().bootstrapModule(AppModule);
  } catch (error) {
    console.error(error);
  }
};

void init();
