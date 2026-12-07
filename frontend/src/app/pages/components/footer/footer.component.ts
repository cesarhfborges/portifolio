import {Component, ChangeDetectionStrategy} from '@angular/core';
import {faGithub, faLinkedin, faStackOverflow, faTelegram} from '@fortawesome/free-brands-svg-icons';
import {personalData} from '../../../shared/data/personal.data';

@Component({
  selector: 'app-footer',
  standalone: false,
  templateUrl: './footer.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './footer.component.css'
})
export class FooterComponent {

  readonly now: Date = new Date();
  readonly personalData = personalData;

  /** Mesma ordem e numeração do menu e dos títulos de seção. */
  readonly sections = [
    {path: '/#about', label: 'app.menu.about'},
    {path: '/#experience', label: 'app.menu.experiences'},
    {path: '/#education', label: 'app.menu.education'},
    {path: '/#skills', label: 'app.menu.skills'},
    {path: '/#projects', label: 'app.menu.projects'},
    {path: '/#contact', label: 'app.footer.contact'},
  ];

  readonly socials = [
    {icon: faGithub, url: personalData.github, label: 'GitHub'},
    {icon: faLinkedin, url: personalData.linkedIn, label: 'LinkedIn'},
    {icon: faStackOverflow, url: personalData.stackOverflow, label: 'Stack Overflow'},
    {icon: faTelegram, url: `https://t.me/${personalData.telegram}`, label: 'Telegram'},
  ];

  readonly stack = ['Angular 22', 'TypeScript', 'Tailwind CSS', 'highlight.js'];

  indexLabel(i: number): string {
    return String(i + 1).padStart(2, '0') + '.';
  }
}
