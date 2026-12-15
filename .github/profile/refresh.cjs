const { execFileSync } = require('node:child_process')
const { localTime, activity, render } = require('./scene.cjs')
const query = `query {
  user(login: "fanweiya") {
    contributionsCollection {
      contributionCalendar {
        weeks { contributionDays { date contributionLevel } }
      }
    }
  }
}`

const response = JSON.parse(execFileSync('gh', ['api', 'graphql', '-f', 'query=' + query], {
  encoding: 'utf8', timeout: 45000
}))
if (response.errors) throw new Error('Failed to read GitHub contribution calendar')
const days = response.data.user.contributionsCollection.contributionCalendar.weeks
  .flatMap(week => week.contributionDays)
const { phase, today } = localTime(new Date())
render(phase, activity(days, today), process.argv[2])
console.log('Rendered Shanghai', phase, 'on', today)
